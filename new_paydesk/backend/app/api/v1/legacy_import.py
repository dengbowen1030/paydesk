"""M5 original-byte import and versioned manual history contracts."""
from typing import Annotated

import hashlib
from urllib.parse import quote
from fastapi import APIRouter, Depends, File, Path, Query, UploadFile, Request
from fastapi.responses import Response, JSONResponse
from app.core.audit import record_audit
from app.core.db import request_db
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.services import legacy_import as service
from app.services.m4_common import digest, dumps, safe_amounts

from app.core.errors import AppError, ERROR_RESPONSES
from app.schemas.common import Identifier
from app.schemas.legacy_import import (
    ImportBatchesResponse, ImportPreviewResponse, CommitImportRequest,
    CommitImportResponse, LegacyShiftsResponse, LegacyShiftResponse,
    CreateLegacyShiftRequest, UpdateLegacyShiftRequest, ReconciliationResponse,
)
from app.schemas.schedules import IsoDate
from .dependencies import session_contract, manager_contract, csrf_contract, request_id_contract

router = APIRouter(tags=["历史导入与补录"], responses=ERROR_RESPONSES,
                   dependencies=[Depends(session_contract), Depends(manager_contract)])
write = [Depends(csrf_contract), Depends(request_id_contract)]


def read(request, model, operation):
    require_session(request, manager=True)
    with request_db(request) as conn:
        return model.model_validate(safe_amounts(operation(conn)))


def _commit_receipt(body):
    """Initial passwords are delivered once, never retained in import receipts."""
    receipt = dict(body)
    receipt["accounts"] = [{"userId": item["userId"], "name": item["name"], "initialPassword": ""} for item in body.get("accounts", [])]
    if receipt["accounts"]:
        notice = "账号已创建；初始密码仅首次响应显示且未保留，如未保存请到人员管理重置密码。"
        receipt["warnings"] = list(body.get("warnings", []))
        if notice not in receipt["warnings"]:
            receipt["warnings"].append(notice)
    return receipt


def mutate(request, model, operation, *, payload, action, target="", reason="历史导入体检", status=200):
    endpoint = request.method + " " + request.scope["route"].path
    signature = digest({"payload": payload, "params": request.path_params})
    request_id = request.headers["X-Request-Id"]
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request, conn, manager=True)
        prior = replay(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=signature)
        if prior:
            replay_body = _commit_receipt(prior.body) if action == "legacy.commit" else prior.body
            if action == "legacy.commit" and replay_body != prior.body:
                conn.execute("UPDATE idempotency_keys SET response_json=? WHERE user_id=? AND request_id=? AND endpoint=?", (dumps(replay_body), actor["id"], request_id, endpoint))
            return JSONResponse(status_code=prior.status, content=replay_body, headers={"Cache-Control": "no-store"})
        result = model.model_validate(safe_amounts(operation(conn, actor)))
        body = result.model_dump(mode="json", by_alias=True)
        record_audit(conn, actor_id=actor["id"], action=action, target_type="legacy", target_id=target or body.get("batch", {}).get("id", body.get("shift", {}).get("id", "")), reason=reason, after=body, ip=client_ip(request))
        receipt = _commit_receipt(body) if action == "legacy.commit" else body
        remember(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=signature, response=StoredResponse(status=status, body=receipt))
        return JSONResponse(status_code=status, content=body, headers={"Cache-Control": "no-store"})


@router.get("/imports", response_model=ImportBatchesResponse, summary="查询原始JSON导入批次")
def imports(request: Request):
    return read(request, ImportBatchesResponse, service.batches)


@router.post("/imports/preview", response_model=ImportPreviewResponse, dependencies=write, summary="保存原始字节并体检，尚不写业务账", description="上传v1～v6 JSON原文件，最大4MiB。保留原字节SHA与规范化SHA，展示映射/冲突/实际覆盖范围；公布和付款状态未知。")
async def preview(request: Request, file: Annotated[UploadFile, File(description="旧JSON原文件")]):
    raw = await file.read(service.MAX_UPLOAD + 1)
    data, version = service.parse_upload(raw)
    return mutate(request, ImportPreviewResponse, lambda conn, actor: service.prepare(conn, actor, request.app.state.settings, raw, file.filename, data, version), payload={"sha256": hashlib.sha256(raw).hexdigest(), "name": file.filename}, action="legacy.preview")


@router.get("/imports/{id}", response_model=ImportPreviewResponse, summary="读取批次预览和最新冲突")
def import_detail(request: Request, id: Annotated[Identifier, Path()]):
    return read(request, ImportPreviewResponse, lambda conn: service.preview_detail(conn, id))


@router.post("/imports/{id}/commit", response_model=CommitImportResponse, dependencies=write, summary="确认映射后原子导入，重叠变更须显式修订")
def commit(request: Request, id: Annotated[Identifier, Path()], body: CommitImportRequest):
    return mutate(request, CommitImportResponse, lambda conn, actor: service.commit(conn, actor, id, body), payload=body.model_dump(mode="json", by_alias=True), action="legacy.commit", target=id, reason=body.reason)


@router.post("/imports/{id}/original", response_class=Response, dependencies=[Depends(csrf_contract)], responses={200: {"description": "原始上传字节，attachment下载", "content": {"application/json": {"schema": {"type": "string", "format": "binary"}}}}}, summary="原样下载JSON原档，敏感导出校验CSRF")
def original(request: Request, id: Annotated[Identifier, Path()]):
    require_session(request, manager=True)
    with request_db(request) as conn:
        raw, name = service.original(conn, request.app.state.settings, id)
    return Response(raw, media_type="application/json", headers={"Cache-Control": "no-store", "Content-Disposition": "attachment; filename=legacy.json; filename*=UTF-8''" + quote(name, safe="")})


@router.get("/imports/{id}/reconciliation", response_model=ReconciliationResponse, summary="读取同份备份与旧程序的对账结果，未执行不得报通过")
def reconciliation(request: Request, id: Annotated[Identifier, Path()]):
    return read(request, ReconciliationResponse, lambda conn: service.reconciliation(conn, id))


@router.get("/manual-shifts", response_model=LegacyShiftsResponse, summary="查询历史七模块班次及冻结计算结果")
def manual_shifts(request: Request, import_id: Annotated[Identifier | None, Query(alias="importId")] = None, date_from: Annotated[IsoDate | None, Query(alias="dateFrom")] = None, date_to: Annotated[IsoDate | None, Query(alias="dateTo")] = None, shop_id: Annotated[Identifier | None, Query(alias="shopId")] = None, employee_id: Annotated[Identifier | None, Query(alias="employeeId")] = None, offset: Annotated[int, Query(ge=0)] = 0, limit: Annotated[int, Query(ge=1, le=1000)] = 100):
    return read(request, LegacyShiftsResponse, lambda conn: service.shifts(conn, import_id, date_from, date_to, shop_id, employee_id, offset, limit))


@router.get("/manual-shifts/{id}", response_model=LegacyShiftResponse, summary="读取历史班次及不可变版本")
def manual_shift_detail(request: Request, id: Annotated[Identifier, Path()]):
    return read(request, LegacyShiftResponse, lambda conn: service.shift_detail(conn, id))


@router.post("/manual-shifts", response_model=LegacyShiftResponse, status_code=201, dependencies=write, summary="新增七模块历史补录，不自动公布或付款")
def create_manual_shift(request: Request, body: CreateLegacyShiftRequest):
    return mutate(request, LegacyShiftResponse, lambda conn, actor: service.save_shift(conn, actor, body), payload=body.model_dump(mode="json", by_alias=True), action="legacy.manual_create", reason=body.reason, status=201)


@router.patch("/manual-shifts/{id}", response_model=LegacyShiftResponse, dependencies=write, summary="修订七模块历史输入，保留版本并沿用M4补差")
def revise_manual_shift(request: Request, id: Annotated[Identifier, Path()], body: UpdateLegacyShiftRequest):
    return mutate(request, LegacyShiftResponse, lambda conn, actor: service.save_shift(conn, actor, body, id), payload=body.model_dump(mode="json", by_alias=True), action="legacy.manual_revise", target=id, reason=body.reason)

