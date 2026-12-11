"""Attendance and the union of shop windows with personal artifact access."""
from datetime import date, datetime, timedelta
import json

from app.core.errors import AppError
from app.services import m3_common as common
from app.services.m3_authz import can_access_shop_window
from app.services.schedules import schedule_item, schedule_items, write_history


def recent_members(conn, shop_id):
    rows = conn.execute("""SELECT w.employee_id,u.name,MAX(w.id) AS latest
                           FROM work_entries w JOIN users u ON u.id=w.employee_id
                           WHERE w.shop_id=? GROUP BY w.employee_id ORDER BY latest DESC LIMIT 4""", (shop_id,))
    return [{"employeeId": row["employee_id"], "employeeName": row["name"], "position": index}
            for index, row in enumerate(rows, 1)]


def windows(conn, actor):
    result = []
    for shop in conn.execute("SELECT * FROM shops ORDER BY created_at,id"):
        permitted = can_access_shop_window(conn, actor, shop["id"])
        result.append({"shopId": shop["id"], "shopName": shop["name"], "shopStatus": shop["status"],
                       "inRecentWindow": permitted,
                       "recentEmployees": []})
    return result


def in_shift_time(row):
    from app.services.schedules import shift_times
    starts, ends = shift_times(row["date"], row["slot"])
    return datetime.fromisoformat(starts).timestamp() <= common.now_epoch() < datetime.fromisoformat(ends).timestamp()


def workspace(conn, actor):
    today = common.today_beijing()
    yesterday = (date.fromisoformat(today) - timedelta(days=1)).isoformat()
    rows = list(conn.execute("""SELECT * FROM schedules WHERE status='active'
                                AND (date=? OR (date=? AND slot='overnight'))
                                ORDER BY date,slot,created_at,id""", (today, yesterday)))
    rows = [r for r in rows if (r["date"] == today or in_shift_time(r)) and
            (actor["role"] == "manager" or r["employee_id"] == actor["id"])]
    active = {s["id"] for s in conn.execute("SELECT id FROM shops WHERE status='active'")}
    items = schedule_items(conn, rows, manager=actor["role"] == "manager")
    for row, item in zip(rows, items):
        item["startedShopIds"] = [c["shopId"] for c in item["shopCheckins"] if c["checkedIn"]]
        item["canStartWork"] = (actor["role"] == "employee" and in_shift_time(row) and
                                bool((set(item["shopIds"]) - set(item["startedShopIds"])) & active))
    return {"role": actor["role"], "serverNowEpochMs": common.epoch_ms(), "serverNowIso": common.now_iso(),
            "todayBeijing": today, "shifts": items, "windowShops": windows(conn, actor)}


def check_in_access(conn, actor, body):
    row = common.get_shift(conn, body.shift_id)
    if actor["role"] != "employee" or row["employee_id"] != actor["id"]:
        raise AppError("FORBIDDEN", 403, "只能从本人的排班点击上班")
    if row["status"] != "active":
        raise AppError("WORK_ENTRY_OUT_OF_WINDOW", 409, "该排班已取消")
    assigned = set(json.loads(row["shop_ids_json"]))
    if not set(body.shop_ids) <= assigned:
        raise AppError("VALIDATION_ERROR", 422, "请选择本班负责的店铺")
    started = {r["shop_id"] for r in conn.execute("SELECT shop_id FROM work_entries WHERE shift_id=?", (row["id"],))}
    missing = [shop for shop in body.shop_ids if shop not in started]
    if missing:
        if not in_shift_time(row):
            raise AppError("WORK_ENTRY_OUT_OF_WINDOW", 409, "请在班次开始后、结束前点击上班")
        for shop in missing:
            status = conn.execute("SELECT status FROM shops WHERE id=?", (shop,)).fetchone()
            if status is None or status["status"] != "active":
                raise AppError("WORK_ENTRY_OUT_OF_WINDOW", 409, "所选店铺已停用，不能点击上班")
    return row, missing


def check_in(conn, actor, body, row, missing):
    before = schedule_item(conn, row)
    if missing:
        for shop in missing:
            conn.execute("INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES (?,?,?,?)",
                         (row["id"], shop, actor["id"], common.now_epoch()))
        conn.execute("UPDATE schedules SET work_started=1,version=version+1 WHERE id=? AND work_started=0", (row["id"],))
    after = schedule_item(conn, common.get_shift(conn, row["id"]))
    if missing:
        write_history(conn, actor["id"], "check-in", before, after, "员工点击上班", common.now_epoch())
    result = {"shift": after,
              "checkedInShopIds": [c["shopId"] for c in after["shopCheckins"] if c["checkedIn"]],
              "windowShopIds": [s["shopId"] for s in windows(conn, actor) if s["inRecentWindow"]]}
    return result, before


def records(conn, actor, selected_date=None, shop_id=None):
    from app.services import business, proofs
    from app.services.m3_authz import can_access_own_artifact

    selected_date = selected_date or common.today_beijing()
    all_windows = windows(conn, actor)
    window_ids = {s["shopId"] for s in all_windows if s["inRecentWindow"]}
    if shop_id is not None and not any(s["shopId"] == shop_id for s in all_windows):
        raise AppError("NOT_FOUND", 404, "店铺不存在")
    bundles = []
    associated_shops = set()
    for row in conn.execute("SELECT * FROM schedules WHERE date=? ORDER BY slot,created_at,id", (selected_date,)):
        assigned = set(json.loads(row["shop_ids_json"]))
        personal = assigned if row["employee_id"] == actor["id"] else set()
        materials = list(conn.execute("SELECT * FROM proofs WHERE shift_id=? ORDER BY shop_id,phase", (row["id"],)))
        entries = list(conn.execute("""SELECT * FROM business_entries WHERE source_shift_id=? OR target_shift_id=?
                                       ORDER BY first_submitted_at,id""", (row["id"], row["id"])))
        for proof in materials:
            if can_access_own_artifact(actor, kind="proof", row=proof, shift=row):
                personal = personal | {proof["shop_id"]}
        for entry in entries:
            target = common.get_shift(conn, entry["target_shift_id"])
            if can_access_own_artifact(actor, kind="business", row=entry, target_shift=target):
                personal = personal | {entry["shop_id"]}
        associated_shops.update(personal)
        allowed = (assigned & window_ids) | personal
        if shop_id is not None:
            allowed &= {shop_id}
        if not allowed:
            continue
        proof_items = [proofs.proof_item(conn, actor, p) for p in materials
                       if p["shop_id"] in allowed and proofs.can_read_proof(conn, actor, p)]
        entry_items = [business.entry_item(conn, actor, e) for e in entries
                       if e["shop_id"] in allowed and business.can_read_entry(conn, actor, e)]
        bundles.append({"shift": common.restrict_shift(schedule_item(conn, row), allowed), "proofs": proof_items,
                        "businessEntries": entry_items, "canOpenShiftDetails": True})
    if shop_id is not None and shop_id not in window_ids | associated_shops:
        raise AppError("SHOP_WINDOW_FORBIDDEN", 403, "所选日期无本店本人关联记录")
    return {"role": actor["role"], "date": selected_date, "serverNowEpochMs": common.epoch_ms(),
            "windowShopIds": sorted(window_ids), "windowShops": all_windows, "bundles": bundles}
