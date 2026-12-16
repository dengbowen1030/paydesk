"""Durable, single-worker WeCom delivery; no network or image work in mutations.

Automatic notifications are enabled solely by the webhook environment setting.
HTTP runs outside the SQLite transaction and write_lock, while the maintenance
gate pins the active database generation. The manual CLI shares the transport.
Remote acceptance and local acknowledgement cannot be atomic: delivery is at
least once across a crash at that boundary, not exactly once.
"""
from collections import deque
from contextlib import closing
from datetime import datetime
import base64
import hashlib
import io
import json
import logging
import re
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import uuid4

from PIL import Image

from app.core.db import connect_db
from app.core.errors import AppError
from app.core.locks import write_tx
from app.services import finance, images
from app.services.m2_common import BEIJING
from app.services.schedules import SLOTS

LOG = logging.getLogger(__name__)
MAX_IMAGE_BYTES = 2 * 1024 * 1024
MAX_ATTEMPTS = 6
RETRY_DELAYS = (60, 300, 900, 3600, 3600)
SUMMARY_KINDS = ("transfer", "afterSales", "cost")
SLOT_NAMES = {"morning": "早班", "afternoon": "下午班", "evening": "晚班", "overnight": "凌晨班"}


def webhook_configured(settings):
    return bool(settings.wecom_webhook_url and settings.wecom_webhook_url.get_secret_value().strip())


def yuan(cents):
    # Do not round via float, including near the integer-cent boundary.
    return f"{'-' if cents < 0 else ''}{abs(cents) // 100}.{abs(cents) % 100:02d}"


def markdown_name(value):
    # Names must not inject mentions, markup or extra message fields.
    value = " ".join(str(value).split()).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return re.sub(r"([\\`*_\[\]()#|])", r"\\\1", value)


def _enqueue(conn, *, event_key, kind, messages, now):
    if not conn.in_transaction:
        raise RuntimeError("WeCom enqueue requires the caller's write transaction")
    identifier = "wc_" + uuid4().hex
    inserted = conn.execute(
        "INSERT INTO wecom_outbox(id,event_key,kind,payload_json,next_attempt_at,created_at) VALUES (?,?,?,?,?,?) "
        "ON CONFLICT(event_key) DO NOTHING",
        (identifier, event_key, kind, json.dumps({"messages": messages, "imageErrors": []}, ensure_ascii=False), now, now),
    ).rowcount
    return identifier if inserted else None


def enqueue_refund(conn, settings, row):
    """Snapshot only allowlisted fields and file IDs; called only on creation."""
    if row["type"] != "refund" or row["version"] != 1 or not webhook_configured(settings):
        return None
    shift = conn.execute("SELECT date,slot FROM schedules WHERE id=?", (row["source_shift_id"],)).fetchone()
    shop = conn.execute("SELECT name FROM shops WHERE id=?", (row["shop_id"],)).fetchone()[0]
    employee = conn.execute("SELECT name FROM users WHERE id=?", (row["submitter_id"],)).fetchone()[0]
    start, end = SLOTS[shift["slot"]]
    period = f"{start}–{'次日 ' if shift['slot'] == 'overnight' else ''}{end}"
    submitted = datetime.fromtimestamp(row["first_submitted_at"], BEIJING).strftime("%Y-%m-%d %H:%M")
    content = (f"### 退款通知\n门店：{markdown_name(shop)}\n员工：{markdown_name(employee)}\n"
               f"班次：{shift['date']} {SLOT_NAMES[shift['slot']]}（{period}）\n"
               f"退款金额：{yuan(row['amount_cents'])} 元\n提交时间：{submitted}")
    messages = [{"msgtype": "markdown", "markdown": {"content": content}}]
    messages.extend({"fileId": identifier} for identifier in json.loads(row["files_json"]))
    return _enqueue(conn, event_key="refund:" + row["id"], kind="refund", messages=messages, now=row["first_submitted_at"])


def _stop_withdrawn_refund(conn, row):
    """Retire only pending messages, keeping delivery history and the last cursor."""
    if row["kind"] != "refund" or not row["event_key"].startswith("refund:"):
        return False
    entry_id = row["event_key"].removeprefix("refund:")
    if not conn.execute(
        "SELECT 1 FROM business_entry_changes WHERE entry_id=? AND withdrawn_at IS NOT NULL", (entry_id,),
    ).fetchone():
        return False
    # The existing terminal states distinguish no delivery from partial delivery.
    with write_tx(conn):
        conn.execute(
            "UPDATE wecom_outbox SET status=CASE WHEN message_index>0 THEN 'partial' ELSE 'failed' END,"
            "last_error='退款已撤回，停止发送' WHERE id=? AND status='pending'", (row["id"],),
        )
    return True


def enqueue_daily_summary(conn, settings, now_epoch):
    """Enqueue today's snapshot once after the local cutoff; never create arrears."""
    if not webhook_configured(settings):
        return None
    local = datetime.fromtimestamp(now_epoch, BEIJING)
    if local.strftime("%H:%M") < settings.wecom_daily_summary_time:
        return None
    day = local.date().isoformat()
    key = "daily:" + day
    if conn.execute("SELECT 1 FROM wecom_outbox WHERE event_key=?", (key,)).fetchone():
        return None
    totals = {kind: 0 for kind in SUMMARY_KINDS}
    lines = [f"### 每日业务汇总 · {day}", "按计薪归属班次日期，仅含已核对业务（元）"]
    for shop in finance.selected_shops(conn):
        amounts = finance.references(conn, shop["id"], day, kinds=SUMMARY_KINDS)
        if not any(amounts.values()):
            continue
        for kind in SUMMARY_KINDS:
            totals[kind] += amounts[kind]
        lines.append(f"**{markdown_name(shop['name'])}**：转账 {yuan(amounts['transfer'])} / 售后 {yuan(amounts['afterSales'])} / 成本 {yuan(amounts['cost'])}")
    if not any(totals.values()):
        lines.append("今日暂无已核对的转账、售后、成本记录。")
    lines.append(f"**全部门店合计**：转账 {yuan(totals['transfer'])} / 售后 {yuan(totals['afterSales'])} / 成本 {yuan(totals['cost'])}")
    lines.append(f"统计截至 {local.strftime('%H:%M')}（Asia/Shanghai）")
    return _enqueue(conn, event_key=key, kind="daily_summary",
                    messages=[{"msgtype": "markdown", "markdown": {"content": "\n".join(lines)}}], now=now_epoch)


def prepare_image(payload):
    """Validate local bytes, then encode JPEG/PNG <=2 MiB without changing originals."""
    images.validate_image(payload)
    with Image.open(io.BytesIO(payload)) as original:
        if original.format in {"PNG", "JPEG"} and len(payload) <= MAX_IMAGE_BYTES:
            encoded = payload
        else:
            rgba = original.convert("RGBA")
            converted = Image.new("RGB", rgba.size, "white")
            converted.paste(rgba, mask=rgba.getchannel("A"))
            converted.thumbnail((2560, 2560), Image.Resampling.LANCZOS)
            while True:
                for quality in (90, 80, 65, 45):
                    output = io.BytesIO()
                    converted.save(output, format="JPEG", quality=quality, optimize=True)
                    encoded = output.getvalue()
                    if len(encoded) <= MAX_IMAGE_BYTES:
                        break
                if len(encoded) <= MAX_IMAGE_BYTES:
                    break
                if converted.size == (1, 1):
                    raise ValueError("image cannot fit the delivery limit")
                converted.thumbnail((max(1, converted.width // 2), max(1, converted.height // 2)), Image.Resampling.LANCZOS)
    return {"msgtype": "image", "image": {"base64": base64.b64encode(encoded).decode("ascii"),
                                            "md5": hashlib.md5(encoded, usedforsecurity=False).hexdigest()}}


class DeliveryError(Exception):
    """Only credential-free, locally generated messages may enter this error."""


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def send_message(webhook_url, payload):
    """Never log the URL, response body or upstream exception text (may echo key)."""
    try:
        parsed = urlsplit(webhook_url)
        query = parse_qs(parsed.query)
        valid = (parsed.scheme == "https" and parsed.netloc == "qyapi.weixin.qq.com"
                 and parsed.path == "/cgi-bin/webhook/send" and not parsed.fragment
                 and set(query) == {"key"} and len(query["key"]) == 1 and bool(query["key"][0]))
    except ValueError:
        valid = False
    if not valid:
        raise DeliveryError("企业微信 Webhook 地址格式无效，请检查环境变量")
    kind = payload["msgtype"]
    if kind in {"markdown", "text"} and len(payload[kind]["content"].encode("utf-8")) > (4096 if kind == "markdown" else 2048):
        raise DeliveryError("消息超过企业微信字节限制")
    request = Request(webhook_url, data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                      headers={"Content-Type": "application/json"}, method="POST")
    try:
        with build_opener(_NoRedirect()).open(request, timeout=5) as response:
            data = response.read(65537)
            if len(data) > 65536:
                raise DeliveryError("企业微信响应超过大小限制")
            result = json.loads(data)
        code = result.get("errcode") if isinstance(result, dict) else None
        if type(code) is not int:
            raise DeliveryError("企业微信返回无效响应")
        if code != 0:
            raise DeliveryError(f"企业微信发送失败，错误码 {code}")
    except DeliveryError:
        raise
    except HTTPError as error:
        error.close()
        raise DeliveryError(f"企业微信 HTTP 状态 {error.code}") from None
    except (URLError, TimeoutError, OSError):
        raise DeliveryError("企业微信连接失败或超时") from None
    except Exception:
        raise DeliveryError("企业微信返回无效响应") from None


def safe_error(error):
    # Arbitrary transport/Pillow errors can contain credentials or local paths.
    return str(error) if isinstance(error, DeliveryError) else f"通知处理失败（{type(error).__name__}）"


class RateLimiter:
    """Rolling minute shared by all message kinds in this single worker."""
    def __init__(self):
        self.timestamps = deque()

    def available(self, now):
        while self.timestamps and self.timestamps[0] <= now - 60:
            self.timestamps.popleft()
        return len(self.timestamps) < 20

    def acquire(self, now):
        if not self.available(now):
            return False
        self.timestamps.append(now)
        return True


class WecomWorker:
    def __init__(self, application, *, rate_clock=None):
        self.application = application
        self.rate_clock = rate_clock or time.monotonic
        self.limiter = RateLimiter()
        self.stop_event = threading.Event()
        self.tick_lock = threading.Lock()
        self.thread = None

    def start(self):
        self.thread = threading.Thread(target=self._run, name="paydesk-wecom", daemon=True)
        self.thread.start()

    def stop(self):
        self.stop_event.set()
        if self.thread is not None:
            self.thread.join()

    def _run(self):
        while not self.stop_event.is_set():
            try:
                progressed = self.tick()
            except Exception as error:
                # Log only the class; never exception traceback, payload or URL.
                LOG.warning("WeCom worker iteration failed (%s)", type(error).__name__)
                progressed = False
            self.stop_event.wait(0.05 if progressed else 1)

    def tick(self, now=None):
        """At most one message attempt. Never sleep while holding gate/DB locks."""
        if not self.tick_lock.acquire(blocking=False):
            return False
        gate = self.application.state.maintenance_gate
        token = object()
        entered = False
        try:
            try:
                gate.enter(token)
                entered = True
            except AppError:
                return False
            settings = self.application.state.settings
            if not webhook_configured(settings):
                return False
            now = int(time.time()) if now is None else int(now)
            with closing(connect_db(settings.db_path)) as conn:
                with write_tx(conn):
                    enqueue_daily_summary(conn, settings, now)
                    # Random IDs must not let a same-second arrival interrupt
                    # a refund's markdown/image group. rowid is insertion order.
                    row = conn.execute("SELECT * FROM wecom_outbox WHERE status='pending' AND next_attempt_at<=? "
                                       "ORDER BY created_at,rowid LIMIT 1", (now,)).fetchone()
                if row is None:
                    return False
                if _stop_withdrawn_refund(conn, row):
                    return True
                if not self.limiter.available(self.rate_clock()):
                    return False
                document = json.loads(row["payload_json"])
                message = document["messages"][row["message_index"]]
                is_image = "fileId" in message
                if is_image:
                    try:
                        asset = conn.execute("SELECT * FROM proof_files WHERE id=?", (message["fileId"],)).fetchone()
                        if asset is None:
                            raise ValueError("missing image")
                        with images.safe_path(settings.proof_dir, asset).open("rb") as stream:
                            payload = stream.read(images.MAX_FILE_BYTES + 1)
                        message = prepare_image(payload)
                    except Exception as error:
                        self._advance(conn, row, document, now, image_error=safe_error(error))
                        return True
                    # Image preparation runs outside write_lock and can take time.
                    if _stop_withdrawn_refund(conn, row):
                        return True
                if self.stop_event.is_set() or not self.limiter.acquire(self.rate_clock()):
                    return False
                try:
                    send_message(settings.wecom_webhook_url.get_secret_value().strip(), message)
                except Exception as error:
                    attempt = row["attempts"] + 1
                    reason = safe_error(error)
                    if is_image and attempt >= MAX_ATTEMPTS:
                        self._advance(conn, row, document, now, image_error=reason)
                    else:
                        with write_tx(conn):
                            conn.execute("UPDATE wecom_outbox SET attempts=?,status=?,next_attempt_at=?,last_error=? WHERE id=?",
                                         (attempt, "failed" if attempt >= MAX_ATTEMPTS else "pending",
                                          now + RETRY_DELAYS[min(attempt - 1, len(RETRY_DELAYS) - 1)], reason, row["id"]))
                else:
                    self._advance(conn, row, document, now)
                return True
        finally:
            if entered:
                gate.leave(token)
            self.tick_lock.release()

    @staticmethod
    def _advance(conn, row, document, now, *, image_error=None):
        if image_error:
            document["imageErrors"].append({"index": row["message_index"], "error": image_error})
        index = row["message_index"] + 1
        finished = index == len(document["messages"])
        status = ("partial" if document["imageErrors"] else "sent") if finished else "pending"
        last_error = document["imageErrors"][-1]["error"] if document["imageErrors"] else None
        with write_tx(conn):
            conn.execute("UPDATE wecom_outbox SET payload_json=?,message_index=?,attempts=0,next_attempt_at=?,status=?,sent_at=?,last_error=? WHERE id=?",
                         (json.dumps(document, ensure_ascii=False), index, now, status, now if finished else None, last_error, row["id"]))


def start_worker(application):
    if not webhook_configured(application.state.settings):
        return None
    worker = WecomWorker(application)
    worker.start()
    return worker
