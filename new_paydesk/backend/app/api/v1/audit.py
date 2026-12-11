"""Read-only audit log filters and cursor pagination."""
from typing import Annotated
import base64
import binascii
from datetime import datetime, timezone
import hashlib
import hmac
import json
import secrets

from fastapi import APIRouter, Depends, Query, Request

from app.core.db import request_db
from app.core.errors import AppError, ERROR_RESPONSES
from app.core.security import require_session
from app.schemas.audit import AuditLogsResponse
from .dependencies import MANAGER_DESCRIPTION, session_contract

router = APIRouter(tags=["审计"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])
CURSOR_KEY = secrets.token_bytes(32)


def encode_cursor(row, filters):
    payload = json.dumps([row['created_at'], row['id'], filters], ensure_ascii=False, separators=(',', ':')).encode()
    signature = hmac.digest(CURSOR_KEY, payload, hashlib.sha256)
    return base64.urlsafe_b64encode(signature + payload).decode().rstrip('=')


def decode_cursor(cursor, filters):
    try:
        raw = base64.b64decode(cursor + '=' * (-len(cursor) % 4), altchars=b'-_', validate=True)
        signature, payload = raw[:32], raw[32:]
        if not hmac.compare_digest(signature, hmac.digest(CURSOR_KEY, payload, hashlib.sha256)):
            raise ValueError('invalid signature')
        created_at, identifier, saved_filters = json.loads(payload)
        if saved_filters != filters or any(type(value) is not int or not 0 <= value <= 2**63 - 1
                                          for value in (created_at, identifier)):
            raise ValueError('invalid cursor values')
        return created_at, identifier
    except (ValueError, TypeError, binascii.Error, UnicodeError):
        raise AppError('VALIDATION_ERROR', 422, '分页游标无效') from None


def audit_public(row):
    return {
        'id': row['id'], 'actorId': row['actor_id'], 'action': row['action'],
        'targetType': row['target_type'], 'targetId': row['target_id'], 'reason': row['reason'],
        'before': json.loads(row['before_json']) if row['before_json'] is not None else None,
        'after': json.loads(row['after_json']) if row['after_json'] is not None else None,
        'ip': row['ip'], 'createdAt': datetime.fromtimestamp(row['created_at'], timezone.utc).isoformat(),
    }


@router.get("/audit-logs", response_model=AuditLogsResponse, summary="筛选并翻页审计日志", description=MANAGER_DESCRIPTION + "筛选条件取交集；按 createdAt DESC、id DESC 游标翻页，limit 最大 100，不返回密码、会话或 CSRF 秘密。")
def audit_logs(request: Request, actor_id: Annotated[str | None, Query(alias="actorId", min_length=1, max_length=128, description="操作人标识。", examples=["user-1"])] = None,
               action: Annotated[str | None, Query(min_length=1, max_length=80, description="操作标识精确匹配。", examples=["user.disable"])] = None,
               target_type: Annotated[str | None, Query(alias="targetType", min_length=1, max_length=80, description="目标类型精确匹配。", examples=["user"])] = None,
               cursor: Annotated[str | None, Query(min_length=1, max_length=2048, description="上一页 nextCursor，不透明且应保持筛选条件一致。", examples=["opaque-next-page-cursor"])] = None,
               limit: Annotated[int, Query(ge=1, le=100, description="每页记录上限，1~100。", examples=[50])] = 50) -> AuditLogsResponse:
    require_session(request, manager=True)
    filters = [actor_id, action, target_type]
    clauses, parameters = [], []
    for column, value in zip(('actor_id', 'action', 'target_type'), filters):
        if value is not None:
            clauses.append(f'{column}=?')
            parameters.append(value)
    if cursor is not None:
        created_at, identifier = decode_cursor(cursor, filters)
        clauses.append('(created_at<? OR (created_at=? AND id<?))')
        parameters.extend((created_at, created_at, identifier))
    where = ' WHERE ' + ' AND '.join(clauses) if clauses else ''
    with request_db(request) as connection:
        rows = connection.execute('SELECT * FROM audit_logs' + where + ' ORDER BY created_at DESC,id DESC LIMIT ?',
                                  (*parameters, limit + 1)).fetchall()
    has_next = len(rows) > limit
    rows = rows[:limit]
    return AuditLogsResponse(items=[audit_public(row) for row in rows],
                             nextCursor=encode_cursor(rows[-1], filters) if has_next else None)
