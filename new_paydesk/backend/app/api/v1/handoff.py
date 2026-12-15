"""M3 handoff routes with live authorization and atomic attendance writes."""
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse

from app.core.audit import record_audit
from app.core.db import request_db
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.services import handoff as service
from app.services.m2_common import request_hash

from app.core.errors import ERROR_RESPONSES
from app.schemas.common import Identifier
from app.schemas.handoff import (
    HandoffRecordsResponse, HandoffWorkspaceResponse, WorkCheckInRequest, WorkCheckInResponse,
    WorkCheckOutRequest, WorkCheckOutResponse,
)
from app.schemas.schedules import IsoDate
from .dependencies import APPROVED_DESCRIPTION, EMPLOYEE_DESCRIPTION, csrf_contract, employee_contract, request_id_contract, session_contract

router = APIRouter(tags=["当班交接"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])


@router.get("/handoff/workspace", response_model=HandoffWorkspaceResponse, summary="当班工作台", description=APPROVED_DESCRIPTION + "员工仅见本人排班。除今天外，保留昨日仍在进行的凌晨班、尚未签退或今日补签退的班次。打卡状态来自 work_entries。废弃的 recentEmployees 始终为空，不再按最近4人授权。")
def workspace(request: Request) -> HandoffWorkspaceResponse:
    actor = require_session(request)
    with request_db(request) as conn:
        return service.workspace(conn, actor)


def _attendance(request, request_id, body, *, action, reason, save, response_model):
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request, conn)
        row = service.attendance_access(conn, actor, body)
        intent = {"request_id": request_id, "user_id": actor["id"],
                  "endpoint": f"POST /api/v1/handoff/{action}", "request_hash": request_hash(body)}
        previous = replay(conn, **intent)
        if previous is not None:
            return JSONResponse(status_code=previous.status, content=previous.body)
        data, before = save(conn, actor, body, row)
        if before != data["shift"]:
            service.record_attendance_history(conn, actor, action, before, data["shift"], reason)
            record_audit(conn, actor_id=actor["id"], action=f"handoff.{action}", target_type="schedule",
                         target_id=row["id"], reason=reason, before=before, after=data["shift"], ip=client_ip(request))
        result = response_model.model_validate(data)
        remember(conn, **intent, response=StoredResponse(status=200, body=result.model_dump(mode="json", by_alias=True)))
        return result


@router.post("/handoff/check-in", response_model=WorkCheckInResponse, dependencies=[Depends(employee_contract), Depends(csrf_contract)], summary="点击上班", description=EMPLOYEE_DESCRIPTION + "本人有效排班时段内，所选在营门店均须先保存上班凭证。缺少凭证返回 PROOF_CONFLICT，非时段、已取消排班或停用店返回 WORK_ENTRY_OUT_OF_WINDOW。重复点击不刷新 work_entries 排序。")
def check_in(body: WorkCheckInRequest, request_id: Annotated[str, Depends(request_id_contract)], request: Request) -> WorkCheckInResponse:
    return _attendance(request, request_id, body, action="check-in", reason="员工点击上班",
                       save=service.check_in, response_model=WorkCheckInResponse)


@router.post("/handoff/check-out", response_model=WorkCheckOutResponse, dependencies=[Depends(employee_contract), Depends(csrf_contract)], summary="下班打卡", description=EMPLOYEE_DESCRIPTION + "仅本人有效排班，所选门店均须在本班上班打卡并保存下班凭证，可在班次结束后补打。逐店记录首次下班时间，重复打卡不会覆盖；任一门店不满足条件则整批拒绝。")
def check_out(body: WorkCheckOutRequest, request_id: Annotated[str, Depends(request_id_contract)], request: Request) -> WorkCheckOutResponse:
    return _attendance(request, request_id, body, action="check-out", reason="员工点击下班",
                       save=service.check_out, response_model=WorkCheckOutResponse)


@router.get("/handoff/records", response_model=HandoffRecordsResponse, summary="当班记录", description=APPROVED_DESCRIPTION + "默认北京时间今日。员工仅查看本人提交凭证/业务及计薪归属本人的业务；店长可查全部。显式 shopId 且当日无本人关联记录时返回兼容错误码 SHOP_WINDOW_FORBIDDEN。")
def records(
    request: Request,
    date: Annotated[IsoDate | None, Query(description="YYYY-MM-DD，省略为北京时间今日。")] = None,
    shop_id: Annotated[Identifier | None, Query(alias="shopId", description="可选分店筛选，仍实施两层权限。")] = None,
) -> HandoffRecordsResponse:
    actor = require_session(request)
    with request_db(request) as conn:
        return service.records(conn, actor, date, shop_id)
