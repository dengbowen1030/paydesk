"""Shared M3 clock and explicitly redacted schedule projections."""
from datetime import datetime
import time

from app.core.errors import AppError
from app.schemas.m3_common import ShiftBrief
from app.services.m2_common import BEIJING
from app.services.schedules import schedule_item


def now_epoch():
    return int(time.time())


def epoch_ms():
    return now_epoch() * 1000


def now_iso():
    return datetime.fromtimestamp(now_epoch(), BEIJING).isoformat()


def today_beijing():
    return datetime.fromtimestamp(now_epoch(), BEIJING).date().isoformat()


def get_shift(conn, shift_id):
    row = conn.execute("SELECT * FROM schedules WHERE id=?", (shift_id,)).fetchone()
    if row is None:
        raise AppError("NOT_FOUND", 404, "班次不存在")
    return row


def restrict_shift(item, allowed):
    pairs = [(identifier, name) for identifier, name in zip(item["shopIds"], item["shopNames"]) if identifier in allowed]
    result = {**item, "shopIds": [i for i, _ in pairs], "shopNames": [name for _, name in pairs]}
    if "shopCheckins" in result:
        result["shopCheckins"] = [c for c in result["shopCheckins"] if c["shopId"] in allowed]
    return result


def shift_brief(conn, row, allowed_shop_ids=None):
    item = schedule_item(conn, row)
    if allowed_shop_ids is not None:
        item = restrict_shift(item, allowed_shop_ids)
    fields = ("id", "date", "slot", "employeeId", "employeeName", "shopIds", "shopNames", "status", "startsAt", "endsAt")
    return ShiftBrief.model_validate({k: item[k] for k in fields}).model_dump(mode="json", by_alias=True)
