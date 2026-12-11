"""M5 service-owned consistent backup and staged restore contracts."""
import ipaddress
import secrets
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Path, Request
from fastapi.responses import FileResponse, Response
from starlette.background import BackgroundTask

from app.core.errors import AppError, ERROR_RESPONSES
from app.schemas.common import Identifier
from app.schemas.backups import (
    BackupsResponse, CreateBackupRequest, BackupJobResponse, DiagnosticsResponse,
    RestorePreviewResponse, ApplyRestoreRequest, ApplyRestoreResponse,
)
from .dependencies import session_contract, manager_contract, csrf_contract, request_id_contract
from app.services import backup_service

router = APIRouter(tags=["备份恢复与诊断"], responses=ERROR_RESPONSES)
manager = [Depends(session_contract), Depends(manager_contract)]
write = [*manager, Depends(csrf_contract), Depends(request_id_contract)]


@router.get("/backups", response_model=BackupsResponse, dependencies=manager, summary="备份任务、异地状态、75%/85%容量告警")
def backups(request: Request):
    return backup_service.overview(request.app)


@router.post("/backups", response_model=BackupJobResponse, status_code=202, dependencies=write, summary="启动服务内统一备份作业")
def create_backup(request: Request, body: CreateBackupRequest, background: BackgroundTasks):
    result, identifier = backup_service.create_job(request, body)
    if identifier:
        background.add_task(backup_service.run_backup, request.app, identifier)
    return result


@router.post("/backups/restore/preview", response_model=RestorePreviewResponse, dependencies=write, summary="流式接收完整ZIP到临时目录并校验，尚不切换数据", description="原始application/zip请求体；鉴权后流式落盘并限制大小/可用容量，避免完整图片包驻留内存。校验路径、清单哈希、SQLite完整性、外键、行数和引用文件。", openapi_extra={"requestBody": {"required": True, "content": {"application/zip": {"schema": {"type": "string", "format": "binary"}}}}})
async def preview_restore(request: Request):
    return await backup_service.receive_restore(request)


@router.post("/backups/restore/{id}/apply", response_model=ApplyRestoreResponse, dependencies=write, summary="维护态安全切换已校验数据，保留恢复前目录")
def apply_restore(request: Request, response: Response, id: Annotated[Identifier, Path()], body: ApplyRestoreRequest):
    result = backup_service.apply_restore(request, id, body)
    response.delete_cookie("paydesk_session", path="/api", secure=request.app.state.settings.cookie_secure, httponly=True, samesite="lax")
    return result


@router.get("/backups/{id}", response_model=BackupJobResponse, dependencies=manager, summary="查询备份任务结果")
def backup_detail(request: Request, id: Annotated[Identifier, Path()]):
    return backup_service.get_job(request.app, id)


@router.post("/backups/{id}/download", response_class=Response, dependencies=[*manager, Depends(csrf_contract)], responses={200: {"description": "含数据库、图片、原始JSON及清单的ZIP", "content": {"application/zip": {"schema": {"type": "string", "format": "binary"}}}}}, summary="下载完整备份，敏感导出校验CSRF")
def download_backup(request: Request, id: Annotated[Identifier, Path()]):
    path = backup_service.acquire_download(request.app, id)
    return FileResponse(path, media_type="application/zip", filename=f"paydesk-{id}.zip",
                        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
                        background=BackgroundTask(backup_service.release_download, request.app, id))


@router.post("/diagnostics", response_model=DiagnosticsResponse, dependencies=[*manager, Depends(csrf_contract)], summary="只读完整性诊断，不修复或改账")
def diagnostics(request: Request):
    return backup_service.diagnostics(request.app)


def internal_backup_contract(request: Request, token: Annotated[str, Header(alias="X-Backup-Token", min_length=1)]):
    configured = request.app.state.settings.backup_internal_token
    try:
        loopback = request.client is not None and ipaddress.ip_address(request.client.host).is_loopback
    except ValueError:
        loopback = False
    if not loopback or configured is None or not secrets.compare_digest(token, configured.get_secret_value()):
        raise AppError("FORBIDDEN", 403, "内部备份仅允许本机及有效内部令牌")


@router.post("/internal/backups", response_model=BackupJobResponse, status_code=202, dependencies=[Depends(internal_backup_contract), Depends(request_id_contract)], summary="定时备份内部入口，与手动备份共用服务内写锁", description="仅实际连接地址为loopback且X-Backup-Token匹配BACKUP_INTERNAL_TOKEN可调用；不接受客户端代理IP头作为授权依据。服务须单worker并禁用代理头改写客户端。")
def internal_backup(request: Request, background: BackgroundTasks):
    result, identifier = backup_service.create_job(request, None, internal=True)
    if identifier:
        background.add_task(backup_service.run_backup, request.app, identifier)
    return result

