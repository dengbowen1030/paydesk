"""M2 employee shift-change REST contracts; managers have read-only access."""
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse

from app.core.errors import AppError, ERROR_RESPONSES
from app.core.db import request_db
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.services import shift_changes as service
from app.services.m2_common import request_hash
from app.schemas.shift_changes import (
    ColleagueEligibleShiftsResponse, CreateShiftChangeRequest, RespondShiftChangeRequest,
    ShiftChangeKind, ShiftChangeMutationResponse, ShiftChangesResponse, ShiftChangeStatus,
)
from .dependencies import (
    APPROVED_DESCRIPTION, EMPLOYEE_DESCRIPTION, EntityId, csrf_contract,
    employee_contract, request_id_contract, session_contract,
)

router = APIRouter(tags=["退转换班"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])
employee_write = [Depends(employee_contract), Depends(csrf_contract)]


@router.get("/shift-changes", response_model=ShiftChangesResponse, summary="读取退转换班申请",
            description=APPROVED_DESCRIPTION + "employee 仅查看本人发起或接收的申请，并返回可操作的本人排班与同事 id/name；manager 只读查看全店全部申请与事件，不返回员工操作辅助列表。支持 status/kind 筛选，事件按 id 正序。")
def shift_changes(
    request: Request,
    status: Annotated[ShiftChangeStatus | None, Query(description="按申请状态筛选；省略返回全部状态。")] = None,
    kind: Annotated[ShiftChangeKind | None, Query(description="按退班/转班/换班类型筛选；省略返回全部类型。")] = None,
) -> ShiftChangesResponse:
    actor = require_session(request)
    with request_db(request) as connection:
        return service.overview(connection, actor, status, kind)


@router.get("/shift-changes/colleagues/{id}/shifts", response_model=ColleagueEligibleShiftsResponse,
            dependencies=[Depends(employee_contract)], summary="读取指定同事可换班次",
            description=EMPLOYEE_DESCRIPTION + "用于换班选择，只返回指定 approved 同事当前未开班、未锁定且可换的 active 排班。按 EmployeeScheduleItem 硬裁剪工资和历史内部字段。")
def colleague_shifts(id: EntityId, request: Request) -> ColleagueEligibleShiftsResponse:
    actor = require_session(request)
    with request_db(request) as connection:
        return service.colleague_items(connection, actor, id)


@router.post("/shift-changes", response_model=ShiftChangeMutationResponse, status_code=201,
             dependencies=employee_write, summary="员工发起退转换班",
             description=EMPLOYEE_DESCRIPTION + "withdraw 开班前且未锁定时立即 completed 并返还相应名额与额度；transfer/swap 初始 pending。原/目标班次已有 pending 申请返回 SHIFT_CHANGE_CONFLICT，不满足开班时间或可用条件返回 SHIFT_CHANGE_NOT_ELIGIBLE，锁定返回 SCHEDULE_LOCKED。X-Request-Id 必填，正文不含 requestId；同号同请求重放，同号异体返回 VERSION_CONFLICT。")
def create_shift_change(request: Request, body: CreateShiftChangeRequest,
                        request_id: Annotated[str, Depends(request_id_contract)]) -> ShiftChangeMutationResponse:
    endpoint = 'POST /api/v1/shift-changes'
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection)
        if actor['role'] != 'employee':
            raise AppError('FORBIDDEN', 403, '仅员工可执行此操作')
        fingerprint = request_hash(body)
        previous = replay(connection, request_id=request_id, user_id=actor['id'], endpoint=endpoint, request_hash=fingerprint)
        if previous:
            return JSONResponse(status_code=previous.status, content=previous.body)
        result = ShiftChangeMutationResponse.model_validate(
            service.create(connection, actor, body, ip=client_ip(request)),
        ).model_dump(mode='json', by_alias=True)
        remember(connection, request_id=request_id, user_id=actor['id'], endpoint=endpoint, request_hash=fingerprint,
                 response=StoredResponse(status=201, body=result))
        return JSONResponse(status_code=201, content=result)


@router.post("/shift-changes/{id}/cancel", response_model=ShiftChangeMutationResponse,
             dependencies=employee_write, summary="发起人撤回申请",
             description=EMPLOYEE_DESCRIPTION + "仅原发起人可撤回 pending 申请；其他员工返回 FORBIDDEN，已处理返回 SHIFT_CHANGE_CONFLICT。version 为申请版本。必填 X-Request-Id，重试复用编号。")
def cancel_shift_change(id: EntityId, request: Request, body: RespondShiftChangeRequest,
                        request_id: Annotated[str, Depends(request_id_contract)]) -> ShiftChangeMutationResponse:
    return _respond(request, id, body, request_id, 'cancel')


@router.post("/shift-changes/{id}/accept", response_model=ShiftChangeMutationResponse,
             dependencies=employee_write, summary="接收方确认转班或换班",
             description=EMPLOYEE_DESCRIPTION + "仅接收方可确认 pending 的 transfer/swap。申请 version 不匹配仍返回 409 VERSION_CONFLICT；已被处理返回 SHIFT_CHANGE_CONFLICT。确认时在同一事务复核原/目标排班版本、开班时间和可用性：若原/目标班次已变化、已开班、锁定或不可用，不抛 409 回滚，而将申请置为 status='invalid'、写流转事件并持久化，返回 200 及最新 request。复核通过后原子变更双方店铺，空班软取消，保留占位且 charge_quota=0。必填 X-Request-Id，invalid 响应也随业务事务 remember，同号重放。")
def accept_shift_change(id: EntityId, request: Request, body: RespondShiftChangeRequest,
                        request_id: Annotated[str, Depends(request_id_contract)]) -> ShiftChangeMutationResponse:
    return _respond(request, id, body, request_id, 'accept')


@router.post("/shift-changes/{id}/reject", response_model=ShiftChangeMutationResponse,
             dependencies=employee_write, summary="接收方拒绝转班或换班",
             description=EMPLOYEE_DESCRIPTION + "仅接收方可拒绝 pending 的 transfer/swap；其他员工返回 FORBIDDEN，已处理返回 SHIFT_CHANGE_CONFLICT。校验申请 version，写拒绝原因与流转事件。必填 X-Request-Id，重试复用编号。")
def reject_shift_change(id: EntityId, request: Request, body: RespondShiftChangeRequest,
                        request_id: Annotated[str, Depends(request_id_contract)]) -> ShiftChangeMutationResponse:
    return _respond(request, id, body, request_id, 'reject')


def _respond(request, request_id_path, body, request_id, action):
    endpoint = f'POST /api/v1/shift-changes/{request_id_path}/{action}'
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection)
        if actor['role'] != 'employee':
            raise AppError('FORBIDDEN', 403, '仅员工可执行此操作')
        fingerprint = request_hash(body, request_id_path=request_id_path)
        previous = replay(connection, request_id=request_id, user_id=actor['id'], endpoint=endpoint, request_hash=fingerprint)
        if previous:
            return JSONResponse(status_code=previous.status, content=previous.body)
        result = ShiftChangeMutationResponse.model_validate(
            service.respond(connection, actor, request_id_path, body, action, ip=client_ip(request)),
        ).model_dump(mode='json', by_alias=True)
        remember(connection, request_id=request_id, user_id=actor['id'], endpoint=endpoint, request_hash=fingerprint,
                 response=StoredResponse(status=200, body=result))
        return JSONResponse(status_code=200, content=result)
