"""ASGI entry point. Start with one Uvicorn worker; no database I/O on import."""
from typing import Literal
from contextlib import asynccontextmanager
import asyncio
import secrets

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field
from starlette.datastructures import Headers
from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import Settings
from app.core.db import connect_db
from app.core.migrate import migrate
from app.core.maintenance import MaintenanceGate, MaintenanceMiddleware
from app.core.errors import (
    AppError, ErrorCode, ERROR_STATUS, app_error_handler, http_error_handler,
    internal_error_handler, validation_error_handler,
)


class HealthResponse(BaseModel):
    status: Literal["ok"] = Field(default="ok", description="进程存活状态，不代表业务或数据库已就绪", examples=["ok"])


class RequestBodyLimitMiddleware:
    """Bound API body buffering before routing, JSON parsing, or authentication."""

    max_body_bytes = 1_048_576
    max_upload_body_bytes = 10 * 1024 * 1024
    max_import_body_bytes = 4 * 1024 * 1024 + 64 * 1024
    upload_paths = frozenset({
        "/api/v1/proofs/upload", "/api/v1/business-entries/upload", "/api/v1/chat/upload",
    })

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or not scope["path"].startswith("/api/v1/"):
            await self.app(scope, receive, send)
            return
        headers = Headers(scope=scope)
        # The restore handler authenticates first, then streams a bounded ZIP
        # to disk. Never buffer a complete image backup in application memory.
        if scope["path"] == "/api/v1/backups/restore/preview" and scope["method"] == "POST":
            await self.app(scope, receive, send)
            return
        is_upload = (
            (scope["path"] in self.upload_paths or (scope["path"].startswith('/api/v1/chat/conversations/') and scope["path"].endswith('/upload')))
            and headers.get("content-type", "").split(";", 1)[0].strip().lower() == "multipart/form-data"
        )
        limit = self.max_upload_body_bytes if is_upload else self.max_body_bytes
        if (scope["path"] == "/api/v1/imports/preview"
                and headers.get("content-type", "").split(";", 1)[0].strip().lower() == "multipart/form-data"):
            limit = self.max_import_body_bytes

        async def reject() -> None:
            response = await app_error_handler(
                Request(scope), AppError("VALIDATION_ERROR", 422, "请求体超出允许大小上限"),
            )
            await response(scope, receive, send)

        for value in headers.getlist("content-length"):
            try:
                declared_size = int(value)
            except ValueError:
                # An unusable declaration never disables the actual byte limit.
                continue
            if declared_size > limit:
                await reject()
                return

        # Buffer only a bounded bytearray, not an unbounded list of ASGI messages.
        # Pre-reading also protects routes whose auth dependency never reads a body.
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > limit:
                await reject()
                return
            body.extend(chunk)
            if not message.get("more_body", False):
                break

        replayed = False

        async def replay_body() -> Message:
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        await self.app(scope, replay_body, send)


def create_app(settings: Settings | None = None) -> FastAPI:
    """Construct without disk I/O; migrate before accepting requests."""
    from app.api.v1 import router

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        from app.services.backup_service import initialize, recover_interrupted_jobs
        initialize(application)
        path = application.state.settings.db_path
        path.parent.mkdir(parents=True, exist_ok=True)
        connection = connect_db(path)
        try:
            migrate(connection)
            from app.services.wecom_keys import initialize_primary
            initialize_primary(connection, application.state.settings)
        finally:
            connection.close()
        recover_interrupted_jobs(application)
        from app.services.wecom import start_worker
        worker = start_worker(application)
        application.state.wecom_worker = worker
        try:
            yield
        finally:
            active_worker = application.state.wecom_worker
            if active_worker is not None:
                await asyncio.to_thread(active_worker.stop)

    application = FastAPI(
        title="PayDesk M5 API", version="5.0.0", lifespan=lifespan,
        description=(
            "M1/M2 完整业务实现：认证、人员、店铺、薪酬设置、审计、基础排班、三轮抢班与员工自助退转换班。"
            "M3 已实现：逐店提交上班凭证、上班打卡、提交下班凭证、下班打卡，以及当班记录、分类业务双归属与分店群聊。"
            "M4 已实现：店长核对、自定义公式、跨店逐店算薪、奖惩、月度结算补差及脱敏查薪。"
            "M5：经营流水、其他收支、利润、旧JSON原档导入/历史修订、一致备份恢复和只读诊断。"
            "仅工资概览允许 approved 员工查询，员工契约只含本人已公布月份、总额与最新公布时间。"
            "日常算薪按班次与门店逐店冻结公式、提成和投流；待公布工资单过期后须原子刷新，零差额不建补差单。"
            "员工响应硬裁剪工资和他人抢班名单；真实打卡读取 work_entries，workStarted 仅是排班锁。"
            "员工仅访问本人提交或计薪归属材料，提交人首次提交后 24 小时内可修改；审核通过账号可访问总群及分店，历史日期和停用店只读。"
            "幂等写接口必填 X-Request-Id，不在 JSON Body 或 Form 中传递；无状态公式试算不要求幂等头。"
            "图片上传路径允许multipart请求体至10MiB；原档文件最多4MiB，恢复ZIP鉴权后流式处理。"
            "生产实现使用单 worker、write_lock + BEGIN IMMEDIATE。"
            "非 approved 账号登录后仅能调用 auth/me 和 auth/logout。"
            "所有写接口校验 X-CSRF-Token；生产 Cookie 强制 Secure。"
        ),
        openapi_url="/api/v1/openapi.json", docs_url="/api/v1/docs", redoc_url=None,
    )
    application.state.settings = settings if settings is not None else Settings.from_env()
    application.state.initial_settings = application.state.settings
    application.state.maintenance_gate = MaintenanceGate()
    application.state.signing_key = secrets.token_bytes(32)
    application.add_exception_handler(AppError, app_error_handler)
    application.add_exception_handler(RequestValidationError, validation_error_handler)
    application.add_exception_handler(HTTPException, http_error_handler)
    application.add_exception_handler(Exception, internal_error_handler)

    @application.middleware("http")
    async def prevent_session_response_caching(request: Request, call_next):
        response = await call_next(request)
        if "paydesk_session" in request.cookies or getattr(request.state, "auth_session", None) is not None:
            if response.headers.get("Cache-Control") != "private, no-store":
                response.headers["Cache-Control"] = "no-store"
        return response

    application.add_middleware(RequestBodyLimitMiddleware)
    application.add_middleware(MaintenanceMiddleware)

    @application.get("/api/v1/health", response_model=HealthResponse, tags=["system"], operation_id="health")
    def health() -> HealthResponse:
        return HealthResponse()

    application.include_router(router, prefix="/api/v1")
    original_openapi = application.openapi

    def contract_openapi():
        schema = original_openapi()
        schema["x-error-codes"] = {code.value: ERROR_STATUS[code] for code in ErrorCode}
        return schema

    application.openapi = contract_openapi
    return application


app = create_app()
