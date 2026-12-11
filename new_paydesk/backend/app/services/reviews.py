"""Manager review state backed by the existing M3 proof/business records."""
import json

from app.core.errors import AppError
from app.services import business, m3_common, proofs
from app.services.m4_common import dumps, event, history, manager_business_item, money, shop_name
from app.services.schedules import epoch_iso, schedule_item


def review_document(row):
    if row is None:
        return None
    return {"startCents": row["start_cents"], "endCents": row["end_cents"],
            "proofVersions": json.loads(row["proof_versions_json"]), "status": row["status"],
            "version": row["version"], "updatedAt": epoch_iso(row["updated_at"])}


def business_item(conn, actor, row, shift_id=None):
    return {**manager_business_item(conn, row),
            "isAttributedToShift": shift_id is None or row["target_shift_id"] == shift_id,
            "reviewHistory": history(conn, "review_events", "e.entity_type='business' AND e.entity_id=?", (row["id"],), action=False)}


def detail(conn, actor, shift_id):
    shift = m3_common.get_shift(conn, shift_id)
    units = []
    for shop in json.loads(shift["shop_ids_json"]):
        rows = list(conn.execute("SELECT * FROM proofs WHERE shift_id=? AND shop_id=? ORDER BY phase", (shift_id, shop)))
        current = {p["phase"]: p["version"] for p in rows}
        review = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (shift_id, shop)).fetchone()
        recorded = json.loads(review["proof_versions_json"]) if review else {}
        checked = bool(review and review["status"] == "checked" and current == recorded and set(current) == {"start", "end"})
        start, end = (review["start_cents"], review["end_cents"]) if review else (None, None)
        units.append({"shopId": shop, "shopName": shop_name(conn, shop), "proofs": [proofs.proof_item(conn, actor, p) for p in rows],
            "currentProofVersions": current, "recordedProofVersions": recorded,
            "proofChangedSinceReview": bool(review and current != recorded), "startCents": start, "endCents": end,
            "commuteDiffCents": money(end - start, "上下班差额") if start is not None and end is not None else None,
            "status": "checked" if checked else "pending", "version": review["version"] if review else 0,
            "updatedAt": epoch_iso(review["updated_at"]) if review else None,
            "history": history(conn, "review_events", "e.entity_type='shop' AND e.entity_id=?", (shift_id + "/" + shop,), action=False)})
    entries = [business_item(conn, actor, row, shift_id) for row in conn.execute(
        "SELECT * FROM business_entries WHERE source_shift_id=? OR target_shift_id=? ORDER BY id", (shift_id, shift_id))]
    ready = shift["status"] == "active" and bool(units) and all(unit["status"] == "checked" for unit in units) and all(
        row["checkedStatus"] == "confirmed" for row in entries if row["isAttributedToShift"])
    return {"shift": schedule_item(conn, shift, manager=True), "ready": ready, "shops": units, "businessEntries": entries}


def overview(conn, actor, date=None, shop_id=None):
    date = date or m3_common.today_beijing()
    items = []
    for row in conn.execute("SELECT * FROM schedules WHERE date=? AND status='active' ORDER BY slot,employee_id,id", (date,)):
        if shop_id and shop_id not in json.loads(row["shop_ids_json"]):
            continue
        doc = detail(conn, actor, row["id"])
        entries = [entry for entry in doc["businessEntries"] if entry["isAttributedToShift"]]
        items.append({"shift": doc["shift"], "ready": doc["ready"], "checkedShopCount": sum(x["status"] == "checked" for x in doc["shops"]),
            "totalShopCount": len(doc["shops"]), "pendingBusinessCount": sum(x["checkedStatus"] != "confirmed" for x in entries),
            "confirmedBusinessCount": sum(x["checkedStatus"] == "confirmed" for x in entries)})
    return {"date": date, "todayBeijing": m3_common.today_beijing(), "items": items}


def save_shop(conn, actor, shift_id, shop_id, body):
    shift = m3_common.get_shift(conn, shift_id)
    if shift["status"] != "active" or shop_id not in json.loads(shift["shop_ids_json"]):
        raise AppError("REVIEW_CONFLICT", 409, "班次或店铺归属已变化")
    old = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (shift_id, shop_id)).fetchone()
    if body.version != (old["version"] if old else 0):
        raise AppError("REVIEW_CONFLICT", 409, "核对版本已变化，请刷新")
    current = {row["phase"]: row["version"] for row in conn.execute("SELECT phase,version FROM proofs WHERE shift_id=? AND shop_id=?", (shift_id, shop_id))}
    if body.action == "confirm" and set(current) != {"start", "end"}:
        raise AppError("REVIEW_INCOMPLETE", 409, "确认核对需要上下班两张凭证")
    if current != body.proof_versions:
        raise AppError("REVIEW_PROOF_STALE", 409, "凭证已修订，请核对最新图片")
    now = m3_common.now_epoch()
    conn.execute("INSERT INTO review_shops(shift_id,shop_id,start_cents,end_cents,proof_versions_json,status,version,updated_at,actor_id) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(shift_id,shop_id) DO UPDATE SET start_cents=excluded.start_cents,end_cents=excluded.end_cents,proof_versions_json=excluded.proof_versions_json,status=excluded.status,version=excluded.version,updated_at=excluded.updated_at,actor_id=excluded.actor_id",
        (shift_id, shop_id, body.start_cents, body.end_cents, dumps(body.proof_versions), "checked" if body.action == "confirm" else "pending", body.version + 1, now, actor["id"]))
    conn.execute("UPDATE schedules SET work_started=1 WHERE id=?", (shift_id,))
    after = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (shift_id, shop_id)).fetchone()
    event(conn, "review_events", "entity_type,entity_id,actor_id,reason,before_json,after_json", ("shop", shift_id + "/" + shop_id, actor["id"], body.reason, dumps(review_document(old)) if old else None, dumps(review_document(after))))
    return detail(conn, actor, shift_id)


def review_business(conn, actor, entry_id, body):
    row = conn.execute("SELECT * FROM business_entries WHERE id=?", (entry_id,)).fetchone()
    if not row:
        raise AppError("NOT_FOUND", 404, "分类业务不存在")
    status = "confirmed" if body.action == "confirm" else "pending"
    if row["version"] != body.version or row["checked_status"] == status:
        raise AppError("REVIEW_CONFLICT", 409, "业务版本或核对状态已变化")
    if any(m3_common.get_shift(conn, row[key])["status"] != "active" for key in ("source_shift_id", "target_shift_id")):
        raise AppError("REVIEW_CONFLICT", 409, "业务关联班次已取消")
    before = business._base_item(conn, row)
    conn.execute("UPDATE business_entries SET checked_status=?,version=version+1,updated_at=? WHERE id=?", (status, m3_common.now_epoch(), entry_id))
    after = conn.execute("SELECT * FROM business_entries WHERE id=?", (entry_id,)).fetchone()
    event(conn, "review_events", "entity_type,entity_id,actor_id,reason,before_json,after_json", ("business", entry_id, actor["id"], body.reason, dumps(before), dumps(business._base_item(conn, after))))
    return {"entry": business_item(conn, actor, after)}
