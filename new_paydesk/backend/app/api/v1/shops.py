"""Shop management and employee-safe listing contracts."""
from datetime import datetime, timezone
import time
from uuid import uuid4

from fastapi import APIRouter, Depends, Request

from app.core.audit import record_audit
from app.core.db import request_db
from app.core.errors import AppError, ERROR_RESPONSES
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.schemas.shops import CreateShopRequest, EmployeeShopsResponse, ManagerShopsResponse, ShopActionRequest, ShopResponse, UpdateShopRequest
from .dependencies import APPROVED_DESCRIPTION, EntityId, MANAGER_DESCRIPTION, csrf_contract, session_contract

router = APIRouter(tags=["店铺"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])
write = [Depends(csrf_contract)]


def shop_public(row):
    return {
        'id': row['id'], 'name': row['name'], 'status': row['status'],
        'note': row['note'], 'version': row['version'],
        'createdAt': datetime.fromtimestamp(row['created_at'], timezone.utc).isoformat(),
    }


def get_shop(connection, shop_id):
    row = connection.execute('SELECT * FROM shops WHERE id=?', (shop_id,)).fetchone()
    if row is None:
        raise AppError('NOT_FOUND', 404, '店铺不存在')
    return row


def check_version(row, version):
    if row['version'] != version:
        raise AppError('VERSION_CONFLICT', 409, '数据已更新，请刷新后重试')


@router.get("/shops", response_model=EmployeeShopsResponse | ManagerShopsResponse, summary="读取店铺", description=APPROVED_DESCRIPTION + "employee 每店严格仅返回 id/name/status；manager 额外返回 note/version/createdAt。包含停用店铺，按创建时间与 id 排序。")
def shops(request: Request) -> EmployeeShopsResponse | ManagerShopsResponse:
    actor = require_session(request)
    with request_db(request) as connection:
        rows = connection.execute('SELECT * FROM shops ORDER BY created_at ASC,id ASC').fetchall()
    if actor['role'] == 'employee':
        return EmployeeShopsResponse(items=[{key: row[key] for key in ('id', 'name', 'status')} for row in rows])
    return ManagerShopsResponse(items=[shop_public(row) for row in rows])


@router.post("/shops", response_model=ShopResponse, status_code=201, dependencies=write, summary="新增店铺", description=MANAGER_DESCRIPTION + "新建请求 version=0，创建 active 店铺并返回 version=1，记录审计。")
def create_shop(body: CreateShopRequest, request: Request) -> ShopResponse:
    actor = require_session(request, manager=True)
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        identifier = uuid4().hex
        connection.execute('INSERT INTO shops (id,name,note,status,created_at,version) VALUES (?,?,?,?,?,1)',
                           (identifier, body.name, body.note, 'active', int(time.time())))
        after = shop_public(get_shop(connection, identifier))
        record_audit(connection, actor_id=actor['id'], action='shop.create', target_type='shop',
                     target_id=identifier, after=after, ip=client_ip(request))
    return ShopResponse(shop=after)


@router.patch("/shops/{id}", response_model=ShopResponse, dependencies=write, summary="编辑店铺", description=MANAGER_DESCRIPTION + "至少提供 name/note 之一；写事务内校验并递增 version，记录审计；不能在此修改 status。")
def update_shop(id: EntityId, body: UpdateShopRequest, request: Request) -> ShopResponse:
    actor = require_session(request, manager=True)
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        row = get_shop(connection, id)
        check_version(row, body.version)
        before = shop_public(row)
        connection.execute('UPDATE shops SET name=?,note=?,version=version+1 WHERE id=?',
                           (body.name if 'name' in body.model_fields_set else row['name'],
                            body.note if 'note' in body.model_fields_set else row['note'], id))
        after = shop_public(get_shop(connection, id))
        record_audit(connection, actor_id=actor['id'], action='shop.update', target_type='shop',
                     target_id=id, reason=body.reason, before=before, after=after, ip=client_ip(request))
    return ShopResponse(shop=after)


def change_shop_status(request, identifier, body, status):
    actor = require_session(request, manager=True)
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        row = get_shop(connection, identifier)
        check_version(row, body.version)
        if row['status'] == status:
            raise AppError('VALIDATION_ERROR', 422, '店铺状态不允许此操作')
        if status == 'inactive' and connection.execute(
            "SELECT COUNT(*) FROM shops WHERE status='active' AND id<>?", (identifier,)
        ).fetchone()[0] == 0:
            raise AppError('LAST_ACTIVE_SHOP', 409, '至少保留一家在营店铺')
        before = shop_public(row)
        connection.execute('UPDATE shops SET status=?,version=version+1 WHERE id=?', (status, identifier))
        after = shop_public(get_shop(connection, identifier))
        action = 'shop.disable' if status == 'inactive' else 'shop.enable'
        record_audit(connection, actor_id=actor['id'], action=action, target_type='shop', target_id=identifier,
                     reason=body.reason, before=before, after=after, ip=client_ip(request))
    return ShopResponse(shop=after)


@router.post("/shops/{id}/disable", response_model=ShopResponse, dependencies=write, summary="停用店铺", description=MANAGER_DESCRIPTION + "至少保留 1 家 active 店铺，最后一家返回 409 LAST_ACTIVE_SHOP。write_lock + BEGIN IMMEDIATE 内计数、校验版本并停用，防止并发停用所有店铺；保留历史并写审计。")
def disable_shop(id: EntityId, body: ShopActionRequest, request: Request) -> ShopResponse:
    return change_shop_status(request, id, body, 'inactive')


@router.post("/shops/{id}/enable", response_model=ShopResponse, dependencies=write, summary="启用店铺", description=MANAGER_DESCRIPTION + "inactive → active；写事务内校验并递增 version，记录审计。")
def enable_shop(id: EntityId, body: ShopActionRequest, request: Request) -> ShopResponse:
    return change_shop_status(request, id, body, 'active')
