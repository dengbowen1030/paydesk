"""Manager operations over the durable WeCom queue and external credentials."""
import json
import time
from uuid import uuid4

from app.core.errors import AppError
from app.schemas.wecom import contains_url
from app.services import wecom
from app.services.schedules import epoch_iso


def _failure_count(conn):
    return conn.execute("SELECT COUNT(*) FROM wecom_outbox WHERE status IN ('failed','partial')").fetchone()[0]


def config(conn, settings):
    return {**wecom.read_config(conn, settings), "bots": wecom.list_bots(conn, settings),
            "failureCount": _failure_count(conn)}


def _current(conn, settings, version):
    # The caller owns BEGIN IMMEDIATE. Check before creating any secret file.
    before = config(conn, settings)
    if before["version"] != version:
        raise AppError("VERSION_CONFLICT", 409, "企业微信配置已更新，请刷新后重试")
    return before


def save_config(conn, settings, body):
    before = _current(conn, settings, body.version)
    available = {bot["id"] for bot in before["bots"] if bot["enabled"] and bot["configured"]}
    routes = body.routes.model_dump(by_alias=True)
    if any(target is not None and target not in available for target in routes.values()):
        raise AppError("VALIDATION_ERROR", 422, "请先清空已停用或未配置的机器人绑定，或改选可用机器人")
    conn.execute(
        "UPDATE wecom_config SET version=version+1, summary_time=?, routes_json=? WHERE id=1",
        (body.summary_time, json.dumps(routes)),
    )
    wecom.cancel_unrouted(conn, settings)
    return config(conn, settings), before, "1"


def save_bot(conn, settings, body):
    before = _current(conn, settings, body.version)
    if body.id == "env":
        raise AppError("FORBIDDEN", 403, "环境机器人只能通过服务器配置修改")
    existing = conn.execute("SELECT * FROM wecom_bots WHERE id=?", (body.id,)).fetchone()
    if body.id is not None and existing is None:
        raise AppError("NOT_FOUND", 404, "机器人不存在")
    if any(bot["id"] != body.id and bot["name"] == body.name for bot in before["bots"]):
        raise AppError("VALIDATION_ERROR", 422, "机器人名称已被使用")
    url = body.webhook_url.get_secret_value().strip() if body.webhook_url else ""
    if url:
        reference = wecom.store_webhook(settings, url)
    elif existing:
        reference = existing["secret_ref"]
    else:
        raise AppError("VALIDATION_ERROR", 422, "新增机器人需要填写 Webhook 地址")

    if existing:
        bot_id = body.id
        conn.execute("UPDATE wecom_bots SET name=?, enabled=?, secret_ref=? WHERE id=?",
                     (body.name, body.enabled, reference, bot_id))
    else:
        bot_id = "bot_" + uuid4().hex
        conn.execute("INSERT INTO wecom_bots(id,name,enabled,secret_ref) VALUES (?,?,?,?)",
                     (bot_id, body.name, body.enabled, reference))

    # Preserve environment defaults (NULL routes_json) until a route really changes.
    routes = before["routes"]
    if not body.enabled and bot_id in routes.values():
        unbound = {topic: None if target == bot_id else target for topic, target in routes.items()}
        conn.execute("UPDATE wecom_config SET routes_json=? WHERE id=1", (json.dumps(unbound),))
    conn.execute("UPDATE wecom_config SET version=version+1 WHERE id=1")
    if existing and (not body.enabled or reference != existing["secret_ref"]):
        wecom.cancel_unrouted(conn, settings)
    return config(conn, settings), before, bot_id


def queue_test(conn, settings, bot_id):
    record_id = wecom.queue_test(conn, settings, bot_id, int(time.time()))
    return {"id": record_id}, None, bot_id


def retry(conn, settings, record_id):
    row = conn.execute("SELECT * FROM wecom_outbox WHERE id=?", (record_id,)).fetchone()
    if row is None:
        raise AppError("NOT_FOUND", 404, "通知记录不存在")
    before = {"status": row["status"], "retryCount": row["retry_count"]}
    queued = wecom.retry_record(conn, settings, row, int(time.time()))
    return {"id": queued}, before, record_id


def _summary(payload):
    """Only expose a short preview of text. No raw payload, file ID or image data."""
    messages = json.loads(payload)["messages"]
    for message in messages:
        kind = message.get("msgtype")
        if kind not in {"markdown", "text"}:
            continue
        content = message[kind]["content"]
        lines = [line.strip(" #*") for line in content.splitlines() if line.strip() and not contains_url(line)]
        if lines:
            return " · ".join(lines[:3])[:160]
    return "通知附件"


def _record(conn, settings, row):
    error = row["last_error"]
    if error and contains_url(error):
        error = "通知发送失败，请检查机器人配置"
    return {
        "id": row["id"], "kind": row["kind"], "status": row["status"],
        "botId": row["bot_id"], "botName": row["bot_name"], "summary": _summary(row["payload_json"]),
        "attempts": row["attempts"], "createdAt": epoch_iso(row["created_at"]),
        "sentAt": epoch_iso(row["sent_at"]) if row["sent_at"] is not None else None,
        "nextAttemptAt": epoch_iso(row["next_attempt_at"]) if row["status"] == "pending" else None,
        "lastError": error, "canRetry": wecom.retryable(conn, settings, row), "retryCount": row["retry_count"],
    }


def records(conn, settings, kind, status, bot_id, limit, offset):
    filters = {"kind": kind, "status": status, "bot_id": bot_id}
    active = {key: value for key, value in filters.items() if value is not None}
    where = " WHERE " + " AND ".join(f"{key}=?" for key in active) if active else ""
    params = tuple(active.values())
    total = conn.execute("SELECT COUNT(*) FROM wecom_outbox" + where, params).fetchone()[0]
    rows = conn.execute("SELECT * FROM wecom_outbox" + where + " ORDER BY created_at DESC,rowid DESC LIMIT ? OFFSET ?",
                        (*params, limit, offset))
    return {"total": total, "failureCount": _failure_count(conn),
            "items": [_record(conn, settings, row) for row in rows]}
