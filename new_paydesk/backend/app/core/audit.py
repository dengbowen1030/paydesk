"""Credential-free audit snapshots committed with their business mutation."""
import json
import sqlite3
import time

from pydantic import JsonValue
from pydantic.alias_generators import to_camel


def sanitize_snapshot(value: JsonValue) -> JsonValue:
    """Copy business values while dropping credential fields at every depth."""
    if isinstance(value, dict):
        return {
            to_camel(key): sanitize_snapshot(item)
            for key, item in value.items()
            if not any(marker in key.lower() for marker in ("password", "hash", "csrf", "token", "secret"))
        }
    if isinstance(value, list):
        return [sanitize_snapshot(item) for item in value]
    return value


def record_audit(
    connection: sqlite3.Connection, *, actor_id: str | None, action: str,
    target_type: str, target_id: str, reason: str | None = None,
    before: JsonValue = None, after: JsonValue = None, ip: str | None = None,
) -> int:
    """Insert one event inside the caller's write_lock + write_tx scope."""
    if not connection.in_transaction:
        raise RuntimeError("record_audit requires an active write transaction")
    snapshots = [
        None if value is None else json.dumps(sanitize_snapshot(value), ensure_ascii=False, allow_nan=False)
        for value in (before, after)
    ]
    cursor = connection.execute(
        "INSERT INTO audit_logs(actor_id,action,target_type,target_id,reason,before_json,after_json,ip,created_at) "
        "VALUES (?,?,?,?,?,?,?,?,?)",
        (actor_id, action, target_type, target_id, reason, *snapshots, ip, int(time.time())),
    )
    return cursor.lastrowid
