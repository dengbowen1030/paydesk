"""Manager-only WeCom settings and queue actions. Delivery runs in the worker."""
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse

from app.core.audit import record_audit
from app.core.db import request_db
from app.core.errors import AppError, ERROR_RESPONSES
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_tx
from app.core.security import client_ip, revalidate_session
from app.schemas.common import Identifier
from app.schemas.wecom import (
    WecomActionRequest, WecomConfigResponse, WecomKind, WecomQueuedResponse,
    WecomRecordsResponse, WecomSaveBotRequest, WecomSaveConfigRequest, WecomStatus, contains_url,
)
from app.services import wecom, wecom_admin as service
from app.services.m2_common import request_hash

from .dependencies import (
    EntityId, csrf_contract, manager_contract, request_id_contract, session_contract,
)


router = APIRouter(
    prefix="/wecom", tags=["企业微信通知"], responses=ERROR_RESPONSES,
    dependencies=[Depends(session_contract), Depends(manager_contract)],
)
write = [Depends(csrf_contract), Depends(request_id_contract)]


def _mutate(request, body, model, operation, action):
    endpoint = request.method + " " + request.scope["route"].path
    request_id = request.headers["X-Request-Id"]
    if contains_url(request_id):
        raise AppError("VALIDATION_ERROR", 422, "请求编号不能包含地址")
    intent = body.model_dump(mode="json", by_alias=True)
    if isinstance(body, WecomSaveBotRequest) and body.webhook_url is not None:
        # SecretStr serializes to a constant mask. Distinct keys must not replay
        # each other's result. Only the overall digest is persisted.
        intent["webhookUrl"] = body.webhook_url.get_secret_value().strip()
    signature = request_hash(intent, **request.path_params)
    with request_db(request) as conn, write_tx(conn):
        actor = revalidate_session(request, conn, manager=True)
        prior = replay(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=signature)
        if prior:
            response = JSONResponse(status_code=prior.status, content=prior.body)
        else:
            result, before, target = operation(conn, request.app.state.settings)
            response = model.model_validate(result)
            payload = response.model_dump(mode="json", by_alias=True)
            record_audit(conn, actor_id=actor["id"], action=action, target_type="wecom",
                         target_id=target, before=before, after=payload, ip=client_ip(request))
            remember(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint,
                     request_hash=signature, response=StoredResponse(status=200, body=payload))
    wecom.ensure_worker(request.app)
    return response


@router.get("/config", response_model=WecomConfigResponse, summary="店长查询通知路由和机器人配置状态")
def config(request: Request):
    with request_db(request) as conn, conn:
        conn.execute("BEGIN")
        return service.config(conn, request.app.state.settings)


@router.post("/config", response_model=WecomConfigResponse, dependencies=write, summary="保存各类通知的机器人和每日汇总时间")
def save_config(request: Request, body: WecomSaveConfigRequest):
    return _mutate(request, body, WecomConfigResponse, lambda conn, settings: service.save_config(conn, settings, body),
                   "wecom.config.save")


@router.post("/bots", response_model=WecomConfigResponse, dependencies=write, summary="新增或修改机器人，停用时解除通知绑定")
def save_bot(request: Request, body: WecomSaveBotRequest):
    return _mutate(request, body, WecomConfigResponse, lambda conn, settings: service.save_bot(conn, settings, body),
                   "wecom.bot.update" if body.id else "wecom.bot.create")


@router.post("/bots/{id}/test", response_model=WecomQueuedResponse, dependencies=write, summary="将指定机器人的测试通知加入队列")
def test_bot(request: Request, id: EntityId, body: WecomActionRequest):
    return _mutate(request, body, WecomQueuedResponse, lambda conn, settings: service.queue_test(conn, settings, id),
                   "wecom.bot.test")


@router.get("/records", response_model=WecomRecordsResponse, summary="按通知类型、投递状态和机器人查询发送记录")
def records(
    request: Request, kind: WecomKind | None = None, status: WecomStatus | None = None,
    bot_id: Annotated[Identifier | None, Query(alias="botId")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0, le=9223372036854775807)] = 0,
):
    with request_db(request) as conn, conn:
        conn.execute("BEGIN")
        return service.records(conn, request.app.state.settings, kind, status, bot_id, limit, offset)


@router.post("/records/{id}/retry", response_model=WecomQueuedResponse, dependencies=write, summary="重试原通知中未成功的消息")
def retry(request: Request, id: EntityId, body: WecomActionRequest):
    return _mutate(request, body, WecomQueuedResponse, lambda conn, settings: service.retry(conn, settings, id),
                   "wecom.record.retry")
