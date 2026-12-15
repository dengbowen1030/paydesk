"""Three-round grab endpoints with serialized allocation and durable retries."""
from datetime import datetime
import time
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from app.core.db import request_db
from app.core.errors import AppError, ERROR_RESPONSES
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.schemas.grab_plans import (
    ClaimGrabShiftRequest, ClaimGrabShiftResponse, CloseGrabPlanRequest,
    EmployeeGrabPlansResponse, GrabPlansResponse, ManagerGrabPlanResponse,
    ManagerGrabPlansResponse, SaveGrabPlanRequest, UpdateGrabPlanRequest,
)
from app.services import grab_plans as service
from app.services.m2_common import BEIJING, request_hash
from .dependencies import (
    APPROVED_DESCRIPTION, EMPLOYEE_DESCRIPTION, EntityId, MANAGER_DESCRIPTION,
    csrf_contract, employee_contract, manager_contract, request_id_contract, session_contract,
)

router = APIRouter(tags=["三轮抢班"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])
manager_write = [Depends(manager_contract), Depends(csrf_contract)]
employee_write = [Depends(employee_contract), Depends(csrf_contract)]


@router.get("/grab-plans", response_model=GrabPlansResponse, summary="读取三轮抢班总览",
            description=APPROVED_DESCRIPTION + "employee 每格仅返回名额与本人占位，计划仅返回本人三轮已用额度，不返回 assignees/events；manager 可见占位名单与事件。服务端毫秒时钟用于倒计时校准。")
def grab_plans(request: Request) -> GrabPlansResponse:
    actor = require_session(request)
    now_ms = int(time.time() * 1000)
    with request_db(request) as connection:
        shops = {row["id"]: row for row in connection.execute("SELECT id,name,status FROM shops")}
        plans = [service.plan_item(connection, row, actor, now_ms / 1000, shops=shops)
                 for row in connection.execute("SELECT * FROM grab_plans ORDER BY start_date DESC,created_at DESC,rowid DESC")]
    model = ManagerGrabPlansResponse if actor["role"] == "manager" else EmployeeGrabPlansResponse
    return model.model_validate({"role": actor["role"], "serverNowEpochMs": now_ms,
                                "serverNowIso": datetime.fromtimestamp(now_ms / 1000, BEIJING).isoformat(timespec="milliseconds"),
                                "items": plans})


@router.post("/grab-plans", response_model=ManagerGrabPlanResponse, status_code=201,
             dependencies=manager_write, summary="创建抢班计划",
             description=MANAGER_DESCRIPTION + "覆盖 1..31 天、严格三轮与 1..2000 个名额格；第一轮须在当前时间之后开始，三轮不重叠且不晚于排班首日 00:00 结束。已公开周和已结束或已关闭的计划可再次发布空班，日期与未结束计划重叠返回 GRAB_PLAN_OVERLAP。自动排除已有负责人的门店班次，无可开放空班返回 GRAB_CAPACITY_FULL。X-Request-Id 通过公共幂等存储同号重放，正文不含 requestId。")
def create_grab_plan(body: SaveGrabPlanRequest, request: Request,
                     request_id: Annotated[str, Depends(request_id_contract)]) -> ManagerGrabPlanResponse:
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        fingerprint = request_hash(body)
        endpoint = "POST /api/v1/grab-plans"
        previous = replay(connection, request_id=request_id, user_id=actor["id"], endpoint=endpoint,
                          request_hash=fingerprint)
        if previous is not None:
            return JSONResponse(status_code=previous.status, content=previous.body)
        plan = service.save_plan(connection, actor, body, time.time(), client_ip(request))
        response = ManagerGrabPlanResponse.model_validate({"plan": plan}).model_dump(mode="json", by_alias=True)
        remember(connection, request_id=request_id, user_id=actor["id"], endpoint=endpoint,
                 request_hash=fingerprint, response=StoredResponse(201, response))
        return JSONResponse(status_code=201, content=response)


@router.put("/grab-plans/{id}", response_model=ManagerGrabPlanResponse, dependencies=manager_write,
            summary="修改未开抢计划", description=MANAGER_DESCRIPTION + "仅第一轮开抢前且未关闭可改，其他状态返回 GRAB_PLAN_LOCKED。写事务内校验并递增计划 version，旧版返回 VERSION_CONFLICT。")
def update_grab_plan(id: EntityId, body: UpdateGrabPlanRequest, request: Request) -> ManagerGrabPlanResponse:
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        plan = service.save_plan(connection, actor, body, time.time(), client_ip(request), plan_id=id)
        return ManagerGrabPlanResponse.model_validate({"plan": plan})


@router.post("/grab-plans/{id}/close", response_model=ManagerGrabPlanResponse, dependencies=manager_write,
             summary="提前关闭抢班计划", description=MANAGER_DESCRIPTION + "校验 version 后关闭计划并记录原因，已关闭返回 GRAB_PLAN_LOCKED；关闭后员工抢班返回 GRAB_NOT_OPEN。")
def close_grab_plan(id: EntityId, body: CloseGrabPlanRequest, request: Request) -> ManagerGrabPlanResponse:
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        plan = service.close_plan(connection, actor, id, body, time.time(), client_ip(request))
        return ManagerGrabPlanResponse.model_validate({"plan": plan})


@router.post("/grab-plans/{id}/claims", response_model=ClaimGrabShiftResponse, dependencies=employee_write,
             summary="员工跨店原子抢班", description=EMPLOYEE_DESCRIPTION + "必须携带 X-Request-Id，同号同请求重放，同号异体返回 VERSION_CONFLICT。仅本人参与，跨店同日同班只扣首次成功轮次 1 份额度；任一店未开放、停用或满员整笔回滚并返回 GRAB_CAPACITY_FULL。当前不开放返回 GRAB_NOT_OPEN，额度用完返回 GRAB_QUOTA_EXCEEDED，已负责所选店铺返回 SCHEDULE_CONFLICT，排班锁定返回 SCHEDULE_LOCKED。R2 在同一写锁/事务中执行 replay、名额复核、原子写入和 remember。")
def claim_grab_shift(id: EntityId, body: ClaimGrabShiftRequest, request: Request,
                     request_id: Annotated[str, Depends(request_id_contract)]) -> ClaimGrabShiftResponse:
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection)
        if actor["role"] != "employee":
            raise AppError("FORBIDDEN", 403, "仅员工可执行此操作")
        fingerprint = request_hash(body, plan_id=id)
        endpoint = f"POST /api/v1/grab-plans/{id}/claims"
        previous = replay(connection, request_id=request_id, user_id=actor["id"], endpoint=endpoint,
                          request_hash=fingerprint)
        if previous is not None:
            return JSONResponse(status_code=previous.status, content=previous.body)
        result = service.claim_shift(connection, actor, id, body, time.time(), client_ip(request))
        response = ClaimGrabShiftResponse.model_validate(result).model_dump(mode="json", by_alias=True)
        remember(connection, request_id=request_id, user_id=actor["id"], endpoint=endpoint,
                 request_hash=fingerprint, response=StoredResponse(200, response))
        return JSONResponse(status_code=200, content=response)
