"""Payroll-default and shop-override contract routes."""
from datetime import datetime, timezone
import time

from fastapi import APIRouter, Depends, Request

from app.core.audit import record_audit
from app.core.db import request_db
from app.core.errors import ERROR_RESPONSES
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.schemas.settings import PayrollDefaultsResponse, PayrollDefaultsUpdate, ShopSettingsResponse, ShopSettingsUpdate
from .dependencies import EntityId, MANAGER_DESCRIPTION, csrf_contract, session_contract
from .shops import check_version, get_shop

router = APIRouter(tags=["薪酬设置"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])
write = [Depends(csrf_contract)]
SLOTS = ('morning', 'afternoon', 'evening', 'overnight')


def settings_values(row):
    return {
        'rateBp': row['rate_bp'] if row else None,
        'adCents': {slot: row[f'ad_{slot}_cents'] if row else None for slot in SLOTS},
    }


def settings_public(row):
    return {
        **settings_values(row),
        'version': row['version'] if row else 0,
        'updatedBy': row['updated_by'] if row else None,
        'updatedAt': datetime.fromtimestamp(row['updated_at'], timezone.utc).isoformat()
        if row and row['updated_by'] is not None else None,
    }


def shop_settings_public(connection, shop_id):
    get_shop(connection, shop_id)
    row = connection.execute('SELECT * FROM shop_settings WHERE shop_id=?', (shop_id,)).fetchone()
    defaults = settings_values(connection.execute('SELECT * FROM payroll_settings WHERE id=1').fetchone())
    result = settings_public(row)
    result['shopId'] = shop_id
    result['effective'] = {
        'rateBp': result['rateBp'] if result['rateBp'] is not None else defaults['rateBp'],
        'adCents': {slot: result['adCents'][slot] if result['adCents'][slot] is not None
                    else defaults['adCents'][slot] for slot in SLOTS},
    }
    return result


@router.get("/settings/payroll-defaults", response_model=PayrollDefaultsResponse, summary="读取全局薪酬默认值", description=MANAGER_DESCRIPTION + "从未配置的 rateBp 或某班 adCents 为 null，不能默认为 0 或擅自指定比例。初始 version=0。")
def payroll_defaults(request: Request) -> PayrollDefaultsResponse:
    require_session(request, manager=True)
    with request_db(request) as connection:
        row = connection.execute('SELECT * FROM payroll_settings WHERE id=1').fetchone()
    return PayrollDefaultsResponse(**settings_public(row))


@router.put("/settings/payroll-defaults", response_model=PayrollDefaultsResponse, dependencies=write, summary="设置全局薪酬默认值", description=MANAGER_DESCRIPTION + "全量替换提成和 4 个班次投流；比例整数基点、金额整数分，无投流显式填 0。校验并递增 version，写审计；不回写历史工资快照。")
def update_payroll_defaults(body: PayrollDefaultsUpdate, request: Request) -> PayrollDefaultsResponse:
    actor = require_session(request, manager=True)
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        row = connection.execute('SELECT * FROM payroll_settings WHERE id=1').fetchone()
        check_version(row, body.version)
        before = settings_public(row)
        connection.execute('''UPDATE payroll_settings SET rate_bp=?,ad_morning_cents=?,
            ad_afternoon_cents=?,ad_evening_cents=?,ad_overnight_cents=?,version=version+1,
            updated_by=?,updated_at=? WHERE id=1''',
            (body.rate_bp, *(getattr(body.ad_cents, slot) for slot in SLOTS), actor['id'], int(time.time())))
        after = settings_public(connection.execute('SELECT * FROM payroll_settings WHERE id=1').fetchone())
        record_audit(connection, actor_id=actor['id'], action='settings.payroll-defaults',
                     target_type='payroll_defaults', target_id='1', before=before, after=after, ip=client_ip(request))
    return PayrollDefaultsResponse(**after)


@router.get("/shops/{id}/settings", response_model=ShopSettingsResponse, summary="读取分店覆盖及生效值", description=MANAGER_DESCRIPTION + "覆盖字段 null 表示继承；effective 逐字段计算覆盖值或全局值，全局未配置时仍为 null。提成优先级：员工专属 > 分店 > 全局；此接口 effective 不含具体员工覆盖。未配置分店 version=0。")
def shop_settings(id: EntityId, request: Request) -> ShopSettingsResponse:
    require_session(request, manager=True)
    with request_db(request) as connection:
        result = shop_settings_public(connection, id)
    return ShopSettingsResponse(**result)


@router.put("/shops/{id}/settings", response_model=ShopSettingsResponse, dependencies=write, summary="设置分店薪酬覆盖", description=MANAGER_DESCRIPTION + "全量替换覆盖，null 单独恢复对应字段继承，0 为明确覆盖值。校验并递增 version，写审计；不修改已保存班次参数或快照。")
def update_shop_settings(id: EntityId, body: ShopSettingsUpdate, request: Request) -> ShopSettingsResponse:
    actor = require_session(request, manager=True)
    with request_db(request) as connection, write_lock, write_tx(connection):
        actor = revalidate_session(request, connection, manager=True)
        before = shop_settings_public(connection, id)
        check_version(before, body.version)
        connection.execute('''INSERT INTO shop_settings
            (shop_id,rate_bp,ad_morning_cents,ad_afternoon_cents,ad_evening_cents,ad_overnight_cents,
             version,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,?,?)
            ON CONFLICT(shop_id) DO UPDATE SET rate_bp=excluded.rate_bp,
            ad_morning_cents=excluded.ad_morning_cents,ad_afternoon_cents=excluded.ad_afternoon_cents,
            ad_evening_cents=excluded.ad_evening_cents,ad_overnight_cents=excluded.ad_overnight_cents,
            version=excluded.version,updated_by=excluded.updated_by,updated_at=excluded.updated_at''',
            (id, body.rate_bp, *(getattr(body.ad_cents, slot) for slot in SLOTS), body.version + 1,
             actor['id'], int(time.time())))
        after = shop_settings_public(connection, id)
        record_audit(connection, actor_id=actor['id'], action='settings.shop', target_type='shop_settings',
                     target_id=id, before=before, after=after, ip=client_ip(request))
    return ShopSettingsResponse(**after)
