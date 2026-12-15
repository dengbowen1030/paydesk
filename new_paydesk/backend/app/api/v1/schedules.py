"""M2 schedules: role-safe projections and atomic manager mutations."""
from datetime import date as calendar_date, datetime, timedelta, timezone
import time
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse

from app.core.audit import record_audit
from app.core.db import request_db
from app.core.errors import AppError, ERROR_RESPONSES
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.schemas.common import Identifier, ShiftKey
from app.schemas.schedules import (
    CancelScheduleRequest, CreateScheduleRequest, IsoDate, ManagerScheduleResponse,
    ScheduleHistoryResponse, SchedulesResponse, UpdateScheduleRequest, WeekScheduleResponse,
    EmployeeSchedulesResponse, ManagerSchedulesResponse,
    EmployeeWeekScheduleResponse, ManagerWeekScheduleResponse,
)
from app.services import schedules as service
from app.services import public_weeks
from app.services import schedule_cells
from app.schemas.schedules import ScheduleCellRequest, ScheduleCellResult, ScheduleInbox
from app.schemas.schedules import PublicWeekResponse, PublishWeekRequest
from app.services.m2_common import request_hash
from .dependencies import (
    APPROVED_DESCRIPTION, EntityId, MANAGER_DESCRIPTION, csrf_contract,
    manager_contract, request_id_contract, session_contract,
)

router = APIRouter(tags=["排班"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])
manager_write = [Depends(manager_contract), Depends(csrf_contract)]


@router.post("/schedules/cell", response_model=ScheduleCellResult, dependencies=manager_write, summary="单店补人、换人、取消")
def change_cell(request: Request, body: ScheduleCellRequest, request_id: Annotated[str, Depends(request_id_contract)]):
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request, conn, manager=True)
        key = dict(request_id=request_id, user_id=actor["id"], endpoint="POST /api/v1/schedules/cell",
                   request_hash=request_hash(body))
        previous = replay(conn, **key)
        if previous:
            return JSONResponse(status_code=previous.status, content=previous.body)
        result = schedule_cells.change_cell(conn, actor, body, int(time.time()), client_ip(request))
        remember(conn, **key, response=StoredResponse(200, result))
        return result


@router.get("/schedules/notifications", response_model=ScheduleInbox, summary="本人的排班变动")
def schedule_inbox(request: Request):
    actor = require_session(request)
    with request_db(request) as conn:
        return schedule_cells.inbox(conn, actor["id"])


@router.post("/schedules/notifications/{notice_id}/read", response_model=ScheduleInbox,
             dependencies=[Depends(csrf_contract)], summary="标记本人的排班变动已读")
def read_notice(request: Request, notice_id: int):
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request, conn)
        updated = conn.execute("""UPDATE schedule_notifications SET read_at=coalesce(read_at,unixepoch())
                                  WHERE id=? AND employee_id=?""", (notice_id, actor["id"]))
        if not updated.rowcount:
            raise AppError("NOT_FOUND", 404, "未找到排班消息")
        return schedule_cells.inbox(conn, actor["id"])


@router.get('/schedules/public-week', response_model=PublicWeekResponse, summary='已公开周排班')
def public_week(request: Request, date: Annotated[IsoDate | None, Query()] = None,
                shop_id: Annotated[Identifier | None, Query(alias='shopId')] = None):
    require_session(request)
    start,_ = schedule_week_range(date)
    with request_db(request) as conn:
        return public_weeks.response(conn,start,shop_id)


@router.post('/schedules/week/publish', response_model=PublicWeekResponse, dependencies=manager_write, summary='公开周排班')
def publish_week(body: PublishWeekRequest, request: Request, request_id: Annotated[str, Depends(request_id_contract)]):
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request,conn,manager=True)
        endpoint='POST /api/v1/schedules/week/publish'
        hashed=request_hash(body)
        previous=replay(conn,request_id=request_id,user_id=actor['id'],endpoint=endpoint,request_hash=hashed)
        if previous:
            return JSONResponse(status_code=previous.status,content=previous.body)
        result=public_weeks.publish(conn,actor,body.date,time.time(),client_ip(request))
        remember(conn,request_id=request_id,user_id=actor['id'],endpoint=endpoint,request_hash=hashed,response=StoredResponse(200,result))
        return result


def schedule_date_range(date: str | None, start_date: str | None, end_date: str | None) -> tuple[str, str]:
    """Resolve an inclusive range; callers validate ISO dates before this helper."""
    if date is not None and (start_date is not None or end_date is not None):
        raise AppError("VALIDATION_ERROR", 422, "date 与 startDate/endDate 不可同时使用")
    if (start_date is None) != (end_date is None):
        raise AppError("VALIDATION_ERROR", 422, "startDate 与 endDate 必须同时提供")
    if start_date is None:
        selected = date or datetime.now(timezone(timedelta(hours=8))).date().isoformat()
        return selected, selected
    days = (calendar_date.fromisoformat(end_date) - calendar_date.fromisoformat(start_date)).days + 1
    if not 1 <= days <= 62:
        raise AppError("VALIDATION_ERROR", 422, "日期范围须按首尾含当天计为 1~62 天")
    return start_date, end_date


def schedule_week_range(date: str | None) -> tuple[str, str]:
    selected = calendar_date.fromisoformat(date) if date else datetime.now(timezone(timedelta(hours=8))).date()
    monday = selected - timedelta(days=selected.weekday())
    try:
        sunday = monday + timedelta(days=6)
    except OverflowError:
        raise AppError("VALIDATION_ERROR", 422, "所选日期超出可查询的完整周范围") from None
    return monday.isoformat(), sunday.isoformat()


@router.get("/schedules", response_model=SchedulesResponse, summary="排班与实时查班", description=APPROVED_DESCRIPTION + "date 单日与 startDate/endDate 完整区间互斥；区间首尾均包含且最多 62 天，全部省略默认北京时间今日。employeeId 仅 manager 生效，employee 后端强制本人；shopCheckins 才是真实逐店上班状态。")
def list_schedules(
    request: Request,
    date: Annotated[IsoDate | None, Query(description="指定单日；与区间参数互斥。")] = None,
    start_date: Annotated[IsoDate | None, Query(alias="startDate", description="闭区间起始日，必须与 endDate 成对提供。")] = None,
    end_date: Annotated[IsoDate | None, Query(alias="endDate", description="闭区间结束日，跨度最多 62 天。")] = None,
    shop_id: Annotated[Identifier | None, Query(alias="shopId", description="按负责店铺筛选。")] = None,
    employee_id: Annotated[Identifier | None, Query(alias="employeeId", description="仅 manager 生效；employee 强制本人。")] = None,
    slot: Annotated[ShiftKey | None, Query(description="按标准班次筛选。")] = None,
    include_historical: Annotated[bool, Query(alias="includeHistorical", description="是否融合 history_roster 历史投影。")] = True,
) -> SchedulesResponse:
    actor = require_session(request)
    start, end = schedule_date_range(date, start_date, end_date)
    with request_db(request) as connection:
        items = service.find_schedules(connection, actor, start, end, shop_id=shop_id,
                                       employee_id=employee_id, slot=slot, include_historical=include_historical)
        model = EmployeeSchedulesResponse if actor['role'] == 'employee' else ManagerSchedulesResponse
        return model(role=actor['role'], startDate=start, endDate=end, items=items)


@router.get("/schedules/week", response_model=WeekScheduleResponse, summary="周排班表", description=APPROVED_DESCRIPTION + "date 对齐所在周一至周日，默认北京时间今日。融合 active 日常排班与 history_roster；employee 仅本人且裁剪工资和来源字段，employeeId 筛选仅 manager 生效。")
def week_schedules(
    request: Request,
    date: Annotated[IsoDate | None, Query(description="所在周的任意日期，自动对齐周一至周日。")] = None,
    shop_id: Annotated[Identifier | None, Query(alias="shopId", description="按负责店铺筛选。")] = None,
    employee_id: Annotated[Identifier | None, Query(alias="employeeId", description="仅 manager 生效；employee 强制本人。")] = None,
) -> WeekScheduleResponse:
    actor = require_session(request)
    start, end = schedule_week_range(date)
    with request_db(request) as connection:
        items = service.find_schedules(connection, actor, start, end, shop_id=shop_id, employee_id=employee_id)
        model = EmployeeWeekScheduleResponse if actor['role'] == 'employee' else ManagerWeekScheduleResponse
        return model(role=actor['role'], startDate=start, endDate=end, items=items)


@router.get("/schedules/history", response_model=ScheduleHistoryResponse, summary="排班变更历史", description=APPROVED_DESCRIPTION + "按 before 或 after 的日期匹配；employee 仅返回涉及本人的变更且快照仅含员工安全字段。")
def schedule_history(date: Annotated[IsoDate, Query(description="必填 YYYY-MM-DD，匹配变更前或变更后的日期。")], request: Request) -> ScheduleHistoryResponse:
    actor = require_session(request)
    with request_db(request) as connection:
        return ScheduleHistoryResponse(items=service.history_items(connection, actor, date))


@router.post("/schedules", response_model=ManagerScheduleResponse, status_code=201, dependencies=manager_write, summary="创建排班", description=MANAGER_DESCRIPTION + "原因必填。X-Request-Id 为逻辑提交幂等键；同人同日同班冲突返回 SCHEDULE_CONFLICT，人工排班不占抢班名额。")
def create_schedule(body: CreateScheduleRequest, request_id: Annotated[str, Depends(request_id_contract)], request: Request) -> ManagerScheduleResponse:
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        hashed = request_hash(body)
        endpoint = 'POST /api/v1/schedules'
        previous = replay(connection, request_id=request_id, user_id=actor['id'], endpoint=endpoint, request_hash=hashed)
        if previous is not None:
            return JSONResponse(status_code=previous.status, content=previous.body)
        before, after, row = service.save_schedule(connection, actor['id'], 'create', body, int(time.time()))
        record_audit(connection, actor_id=actor['id'], action='schedule.create', target_type='schedule',
                     target_id=after['id'], reason=body.reason, before=before, after=after, ip=client_ip(request))
        result = ManagerScheduleResponse(schedule=service.schedule_item(connection, row, manager=True))
        response_body = result.model_dump(mode='json', by_alias=True)
        remember(connection, request_id=request_id, user_id=actor['id'], endpoint=endpoint, request_hash=hashed,
                 response=StoredResponse(status=201, body=response_body))
        return result


@router.patch("/schedules/{id}", response_model=ManagerScheduleResponse, dependencies=manager_write, summary="修改排班", description=MANAGER_DESCRIPTION + "提交完整目标排班及 version/reason。版本过期为 VERSION_CONFLICT，workStarted 锁定为 SCHEDULE_LOCKED；改派/改日班或移除店铺须永久释放对应 grab_seats 占位。")
def update_schedule(id: EntityId, body: UpdateScheduleRequest, request: Request) -> ManagerScheduleResponse:
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        before, after, row = service.save_schedule(connection, actor['id'], 'update', body, int(time.time()), id)
        record_audit(connection, actor_id=actor['id'], action='schedule.update', target_type='schedule',
                     target_id=id, reason=body.reason, before=before, after=after, ip=client_ip(request))
        return ManagerScheduleResponse(schedule=service.schedule_item(connection, row, manager=True))


@router.post("/schedules/{id}/cancel", response_model=ManagerScheduleResponse, dependencies=manager_write, summary="取消排班", description=MANAGER_DESCRIPTION + "校验 version，workStarted 锁定为 SCHEDULE_LOCKED；软取消并永久释放 grab_seats 占位，保留 schedule_history 和审计。")
def cancel_schedule(id: EntityId, body: CancelScheduleRequest, request: Request) -> ManagerScheduleResponse:
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        before, after, row = service.save_schedule(connection, actor['id'], 'cancel', body, int(time.time()), id)
        record_audit(connection, actor_id=actor['id'], action='schedule.cancel', target_type='schedule',
                     target_id=id, reason=body.reason, before=before, after=after, ip=client_ip(request))
        return ManagerScheduleResponse(schedule=service.schedule_item(connection, row, manager=True))
