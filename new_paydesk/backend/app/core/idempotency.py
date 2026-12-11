"""M2+ logical-submit idempotency. Client retries reuse the same requestId."""
from dataclasses import dataclass
import json
import sqlite3
import time

from pydantic import JsonValue

from app.core.errors import AppError


@dataclass(frozen=True)
class StoredResponse:
    status: int
    body: JsonValue


def replay(
    connection: sqlite3.Connection, *, request_id: str, user_id: str,
    endpoint: str, request_hash: str,
) -> StoredResponse | None:
    """Look up an intent in the same write_tx as the prospective mutation.

    Replay the original response only if endpoint and request_hash match;
    reject reuse with different contents. A timeout/5xx never rotates the
    client's logical submission key. Expiry/retention is deferred to M2.
    """
    if not connection.in_transaction:
        raise RuntimeError("idempotency replay requires an active write transaction")
    row = connection.execute(
        "SELECT endpoint,request_hash,response_status,response_json FROM idempotency_keys "
        "WHERE user_id=? AND request_id=?", (user_id, request_id),
    ).fetchone()
    if row is None:
        return None
    if row[0] != endpoint or row[1] != request_hash:
        raise AppError("VERSION_CONFLICT", 409, "请求编号已用于其他提交，请重新提交")
    return StoredResponse(status=row[2], body=json.loads(row[3]))


def remember(
    connection: sqlite3.Connection, *, request_id: str, user_id: str,
    endpoint: str, request_hash: str, response: StoredResponse,
) -> None:
    """Persist a result atomically; never replace the first matching response.

    Call replay before applying the business effect, then remember afterward,
    all inside one write_lock + write_tx scope. Retention is a caller concern.
    """
    if replay(connection, request_id=request_id, user_id=user_id,
              endpoint=endpoint, request_hash=request_hash) is not None:
        return
    connection.execute(
        "INSERT INTO idempotency_keys(request_id,user_id,endpoint,request_hash,response_status,response_json,created_at) "
        "VALUES (?,?,?,?,?,?,?)",
        (request_id, user_id, endpoint, request_hash, response.status,
         json.dumps(response.body, ensure_ascii=False, allow_nan=False), int(time.time())),
    )
