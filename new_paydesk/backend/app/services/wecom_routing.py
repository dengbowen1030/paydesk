"""Route once at enqueue time. Never retarget old messages to another group."""
import hashlib
import json
from uuid import uuid4

from app.core.errors import AppError
from app.services.wecom_keys import read_webhook


TOPICS = ("refund", "salary_transfer", "review_extras", "daily_summary", "alert")
LABELS = {"refund": "退款", "refund_update": "退款变更", "salary_transfer": "换号调薪",
          "review_extras": "凭证额外金额", "daily_summary": "每日汇总", "test": "连通性测试"}


def webhook_configured(settings):
    return bool(settings.wecom_webhook_url and settings.wecom_webhook_url.get_secret_value().strip())


def _env_reference(settings):
    digest = hashlib.sha256(settings.wecom_webhook_url.get_secret_value().strip().encode()).hexdigest()
    return "env_" + digest


def read_config(conn, settings):
    row = conn.execute("SELECT * FROM wecom_config WHERE id=1").fetchone()
    routes = json.loads(row["routes_json"]) if row["routes_json"] is not None else {}
    if row["routes_json"] is None and webhook_configured(settings):
        routes = {"refund": "env", "daily_summary": "env"}
    return {"version": row["version"], "summaryTime": row["summary_time"] or settings.wecom_daily_summary_time,
            "routes": {kind: routes.get(kind) for kind in TOPICS}}


def list_bots(conn, settings):
    result = []
    if webhook_configured(settings):
        result.append({"id": "env", "name": "环境机器人", "enabled": True,
                       "configured": True, "source": "environment"})
    for row in conn.execute("SELECT * FROM wecom_bots ORDER BY rowid"):
        result.append({"id": row["id"], "name": row["name"], "enabled": bool(row["enabled"]),
                       "configured": bool(read_webhook(settings, row["secret_ref"])), "source": "managed"})
    return result


def _topic(kind):
    return "refund" if kind == "refund_update" else kind


def _bot(conn, settings, bot_id, *, test=False):
    if not bot_id:
        return None
    if bot_id == "env":
        if webhook_configured(settings):
            return ("env", "环境机器人", _env_reference(settings))
        return None
    bot = conn.execute("SELECT * FROM wecom_bots WHERE id=?", (bot_id,)).fetchone()
    if bot and (bot["enabled"] or test):
        return (bot_id, bot["name"], bot["secret_ref"])
    return None


def _enqueue(conn, *, event_key, kind, messages, now, subject=None, bot=("env", "环境机器人", "env")):
    if not conn.in_transaction:
        raise RuntimeError("WeCom enqueue requires the caller's write transaction")
    identifier = "wc_" + uuid4().hex
    inserted = conn.execute(
        "INSERT INTO wecom_outbox(id,event_key,kind,payload_json,next_attempt_at,created_at,subject,"
        "bot_id,bot_name,secret_ref) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(event_key) DO NOTHING",
        (identifier, event_key, kind, json.dumps({"messages": messages, "imageErrors": []}, ensure_ascii=False),
         now, now, subject, *bot),
    ).rowcount
    return identifier if inserted else None


def queue_event(conn, settings, *, event_key, kind, messages, now, subject=None):
    route = read_config(conn, settings)["routes"][_topic(kind)]
    bot = _bot(conn, settings, route)
    if not bot:
        return None
    return _enqueue(conn, event_key=event_key, kind=kind, messages=messages, now=now, subject=subject, bot=bot)


def queue_test(conn, settings, bot_id, now):
    bot = _bot(conn, settings, bot_id, test=True)
    if not bot or (bot_id != "env" and not read_webhook(settings, bot[2])):
        raise AppError("BUSINESS_CONFLICT", 409, "机器人未配置或密钥不可读取")
    return _enqueue(conn, event_key="test:" + uuid4().hex, kind="test", bot=bot, now=now,
                    messages=[{"msgtype": "text", "text": {"content": "PayDesk 企业微信机器人连通性测试。本条不含业务数据，无需回复。"}}])


def cancel_pending(conn, subject):
    conn.execute("UPDATE wecom_outbox SET status='cancelled',in_flight=0,"
                 "last_error=COALESCE(last_error || '。','') || '业务已变更或撤回，停止旧通知' "
                 "WHERE subject=? AND status IN ('pending','failed','partial')", (subject,))


def _matches(conn, settings, row, config):
    test = row["kind"] == "test"
    if not test and config["routes"][_topic(row["kind"])] != row["bot_id"]:
        return False
    bot = _bot(conn, settings, row["bot_id"], test=test)
    if not bot:
        return False
    return bot[2] == row["secret_ref"] or (row["bot_id"] == "env" and row["secret_ref"] == "env")


def cancel_unrouted(conn, settings):
    config = read_config(conn, settings)
    for row in conn.execute("SELECT DISTINCT kind,bot_id,secret_ref FROM wecom_outbox WHERE status='pending'").fetchall():
        if not _matches(conn, settings, row, config):
            conn.execute("UPDATE wecom_outbox SET status='cancelled',in_flight=0,last_error='路由已解除或机器人已更换' "
                         "WHERE kind=? AND bot_id=? AND secret_ref=? AND status='pending'", tuple(row))


def destination(conn, settings, row):
    if not _matches(conn, settings, row, read_config(conn, settings)):
        return None
    if row["bot_id"] == "env":
        return settings.wecom_webhook_url.get_secret_value().strip()
    return read_webhook(settings, row["secret_ref"])


def retryable(conn, settings, row):
    if row["status"] not in ("failed", "partial"):
        return False
    if row["subject"] and conn.execute(
        "SELECT 1 FROM wecom_outbox WHERE subject=? AND rowid>(SELECT rowid FROM wecom_outbox WHERE id=?) LIMIT 1",
        (row["subject"], row["id"])).fetchone():
        return False
    if row["kind"] == "refund" and row["event_key"].startswith("refund:") and conn.execute(
        "SELECT 1 FROM business_entry_changes WHERE entry_id=? AND withdrawn_at IS NOT NULL",
        (row["event_key"].removeprefix("refund:"),)).fetchone():
        return False
    if row["status"] == "partial" and not json.loads(row["payload_json"])["imageErrors"]:
        return False
    return bool(destination(conn, settings, row))


def retry_record(conn, settings, row, now):
    if not retryable(conn, settings, row):
        raise AppError("BUSINESS_CONFLICT", 409, "记录已变化、通知已过期或原机器人不可用，无法重试")
    data = json.loads(row["payload_json"])
    index = row["message_index"]
    if row["status"] == "partial":
        # Preserve the original payload. Already accepted images and text
        # must not be resent when only a subset of the pictures failed.
        data["retryIndexes"] = [error["index"] for error in data["imageErrors"]]
        index = data["retryIndexes"][0]
        data["imageErrors"] = []
    conn.execute("UPDATE wecom_outbox SET payload_json=?,message_index=?,attempts=0,in_flight=0,"
                 "next_attempt_at=?,status='pending',sent_at=NULL,last_error=NULL,retry_count=retry_count+1 WHERE id=?",
                 (json.dumps(data, ensure_ascii=False), index, now, row["id"]))
    return row["id"]


def queue_alert(conn, settings, row, now):
    # Terminal failures only. The alert channel can fail without recursion.
    if row["kind"] in ("alert", "test"):
        return
    title = LABELS[row["kind"]]
    content = (f"### PayDesk 消息发送告警\n{title}通知未完整送达。\n"
               f"记录编号：{row['id']}\n请店长在「发送记录」中检查并重试。")
    return queue_event(conn, settings, event_key=f"alert:{row['id']}:{row['retry_count']}",
                       kind="alert", messages=[{"msgtype": "markdown", "markdown": {"content": content}}], now=now)
