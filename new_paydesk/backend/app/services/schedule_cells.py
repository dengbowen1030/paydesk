"""Apply changes to one shop under the existing serialized scheduling transaction."""
import json

from app.core.audit import record_audit
from app.core.errors import AppError
from app.schemas.schedules import CancelScheduleRequest, CreateScheduleRequest, UpdateScheduleRequest
from app.services.public_weeks import is_published
from app.services.schedules import epoch_iso, save_schedule


def record_notices(conn, history_id, before, after, now):
    """The employee's inbox is the delivery channel. Commit the change and inbox together."""
    def assignments(item):
        if not item or item["status"] != "active" or not is_published(conn, item["date"]):
            return {}
        return {(item["employeeId"], item["date"], item["slot"], shop): name
                for shop, name in zip(item["shopIds"], item["shopNames"])}

    old, new = assignments(before), assignments(after)
    for kind, src, dst in (("assigned", new, old), ("removed", old, new)):
        for key in src.keys() - dst.keys():
            employee, day, slot, shop = key
            conn.execute("""INSERT INTO schedule_notifications
                         (history_id,employee_id,date,slot,shop_id,shop_name,kind,created_at)
                         VALUES (?,?,?,?,?,?,?,?)""",
                         (history_id, employee, day, slot, shop, src[key], kind, now))


def change_cell(conn, actor, body, now, ip):
    day, slot, shop = body.date, body.slot, body.shop_id
    original = conn.execute("""SELECT s.* FROM schedules s, json_each(s.shop_ids_json) j
                               WHERE s.date=? AND s.slot=? AND j.value=? AND s.status='active'""",
                            (day, slot, shop)).fetchall()
    previous = next((r for r in original if r["id"] == body.previous_id), None)
    if (body.previous_id and not previous) or (original and not previous):
        raise AppError("VERSION_CONFLICT", 409, "排班已变更，请刷新后重试")
    if previous and previous["employee_id"] == body.employee_id:
        raise AppError("SCHEDULE_CONFLICT", 409, "请选择其他员工")
    if len(original) > 1 and body.employee_id:
        raise AppError("SCHEDULE_CONFLICT", 409, "该班次有多名负责人，请先移除多余人员")
    reason = body.reason or ("更换班次负责人" if previous else "空班补人")
    published = is_published(conn, day)

    def apply(action, request, identifier=None):
        before, after, _ = save_schedule(conn, actor["id"], action, request, now, identifier)
        record_audit(conn, actor_id=actor["id"], action="schedule." + action, target_type="schedule",
                     target_id=after["id"], reason=reason, before=before, after=after, ip=ip)

    if previous:
        rest = [s for s in json.loads(previous["shop_ids_json"]) if s != shop]
        if rest:
            apply("update", UpdateScheduleRequest(date=day, slot=slot, employeeId=previous["employee_id"],
                  shopIds=rest, version=body.previous_version, reason=reason), previous["id"])
        else:
            apply("cancel", CancelScheduleRequest(version=body.previous_version, reason=reason), previous["id"])
    if body.employee_id:
        dest = conn.execute("""SELECT * FROM schedules WHERE employee_id=? AND date=? AND slot=?
                               AND status='active'""", (body.employee_id, day, slot)).fetchone()
        shops = json.loads(dest["shop_ids_json"]) if dest else []
        if len(shops) >= 100:
            raise AppError("SCHEDULE_CONFLICT", 409, "该员工本班已达到门店上限")
        params = dict(employeeId=body.employee_id, date=day, slot=slot, shopIds=[*shops, shop], reason=reason)
        if dest:
            apply("update", UpdateScheduleRequest(**params, version=dest["version"]), dest["id"])
        else:
            apply("create", CreateScheduleRequest(**params))
    return {"published": published, "notified": (int(bool(previous)) + int(bool(body.employee_id))) if published else 0}


def inbox(conn, employee):
    rows = conn.execute("""SELECT * FROM schedule_notifications WHERE employee_id=?
                           ORDER BY read_at IS NULL DESC,id DESC LIMIT 50""", (employee,))
    unread = conn.execute("SELECT COUNT(*) FROM schedule_notifications WHERE employee_id=? AND read_at IS NULL",
                          (employee,)).fetchone()[0]
    return {"unread": unread, "items": [
        {"id": r["id"], "date": r["date"], "slot": r["slot"], "shopName": r["shop_name"],
         "kind": r["kind"], "read": r["read_at"] is not None, "createdAt": epoch_iso(r["created_at"])}
        for r in rows]}
