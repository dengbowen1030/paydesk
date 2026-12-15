"""Manager review state backed by the existing M3 proof/business records."""
from collections import defaultdict
import json

from app.core.errors import AppError
from app.services import business, m3_common, proofs
from app.services.m4_common import dumps, event, history, manager_business_item, money, shop_name
from app.services.schedules import epoch_iso, schedule_item, schedule_items


def amount_parts(conn, shift_id, shop_id):
    row = conn.execute("SELECT * FROM review_shop_amounts WHERE shift_id=? AND shop_id=?",
                       (shift_id, shop_id)).fetchone()
    return {phase + kind.title() + "Cents": row[f"{phase}_{kind}_cents"] if row else None
            for phase in ("start", "end") for kind in ("shipped", "traded")}


def review_document(conn, row):
    if row is None:
        return None
    return {**amount_parts(conn, row["shift_id"], row["shop_id"]),
            "startCents": row["start_cents"], "endCents": row["end_cents"],
            "proofVersions": json.loads(row["proof_versions_json"]), "status": row["status"],
            "version": row["version"], "updatedAt": epoch_iso(row["updated_at"])}


def business_item(conn, actor, row, shift_id=None):
    return {**manager_business_item(conn, row), **business.rejection(conn, row["id"]),
            "isAttributedToShift": shift_id is None or row["target_shift_id"] == shift_id,
            "reviewHistory": history(conn, "review_events", "e.entity_type='business' AND e.entity_id=?", (row["id"],), action=False)}


def _checked(review, current):
    return bool(review and review["status"] == "checked" and set(current) == {"start", "end"}
                and current == json.loads(review["proof_versions_json"]))


def detail(conn, actor, shift_id):
    shift = m3_common.get_shift(conn, shift_id)
    units = []
    for shop in json.loads(shift["shop_ids_json"]):
        rows = list(conn.execute("SELECT * FROM proofs WHERE shift_id=? AND shop_id=? ORDER BY phase", (shift_id, shop)))
        current = {p["phase"]: p["version"] for p in rows}
        review = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (shift_id, shop)).fetchone()
        recorded = json.loads(review["proof_versions_json"]) if review else {}
        checked = _checked(review, current)
        start, end = (review["start_cents"], review["end_cents"]) if review else (None, None)
        units.append({**amount_parts(conn, shift_id, shop), "shopId": shop, "shopName": shop_name(conn, shop), "proofs": [proofs.proof_item(conn, actor, p) for p in rows],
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
    rows = conn.execute("SELECT * FROM schedules WHERE date=? AND status='active' ORDER BY slot,employee_id,id", (date,))
    shifts = schedule_items(conn, (r for r in rows if not shop_id or shop_id in json.loads(r["shop_ids_json"])), manager=True)
    if not shifts:
        return {"date": date, "todayBeijing": m3_common.today_beijing(), "items": []}

    # The weekly grid only needs versions and decisions, not every proof and revision history.
    ids = [shift["id"] for shift in shifts]
    placeholders = ",".join("?" for _ in ids)
    versions = defaultdict(dict)
    for proof in conn.execute(f"SELECT shift_id,shop_id,phase,version FROM proofs WHERE shift_id IN ({placeholders})", ids):
        versions[proof["shift_id"], proof["shop_id"]][proof["phase"]] = proof["version"]
    reviews = {(r["shift_id"], r["shop_id"]): r for r in conn.execute(
        f"SELECT shift_id,shop_id,status,proof_versions_json FROM review_shops WHERE shift_id IN ({placeholders})", ids)}
    entries = defaultdict(list)
    for entry in conn.execute(f"""SELECT b.target_shift_id,b.shop_id,b.checked_status,r.entry_id AS rejected
        FROM business_entries b LEFT JOIN business_rejections r ON r.entry_id=b.id
        WHERE b.target_shift_id IN ({placeholders})""", ids):
        entries[entry["target_shift_id"]].append(entry)

    for shift in shifts:
        shift_id = shift["id"]
        pending = [e for e in entries[shift_id] if e["checked_status"] != "confirmed"]
        blocked = {e["shop_id"] for e in pending}
        rejected = {e["shop_id"] for e in pending if e["rejected"] is not None}
        checked = {shop for shop in shift["shopIds"]
                   if _checked(reviews.get((shift_id, shop)), versions[shift_id, shop])}
        statuses = [{"shopId": shop, "checked": shop in checked and shop not in blocked,
                     "needsResubmit": shop in rejected} for shop in shift["shopIds"]]
        # Keep checkedShopCount as the number of shops with checked proofs, independent of business.
        items.append({"shift": shift, "ready": bool(statuses) and len(checked) == len(statuses) and not pending,
                      "shopStatuses": statuses, "checkedShopCount": len(checked), "totalShopCount": len(statuses),
                      "pendingBusinessCount": len(pending), "confirmedBusinessCount": len(entries[shift_id]) - len(pending)})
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
    before = review_document(conn, old)
    parts = []
    for phase in ("start", "end"):
        fields = [f"{phase}_{kind}_cents" for kind in ("shipped", "traded")]
        # A legacy client may resubmit the same total without knowing the split.
        keep = (before and getattr(body, phase + "_cents") == before[phase + "Cents"]
                and body.model_fields_set.isdisjoint(fields))
        if keep:
            parts.extend(before[phase + kind + "Cents"] for kind in ("Shipped", "Traded"))
        else:
            parts.extend(getattr(body, field) for field in fields)
    now = m3_common.now_epoch()
    conn.execute("INSERT INTO review_shops(shift_id,shop_id,start_cents,end_cents,proof_versions_json,status,version,updated_at,actor_id) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(shift_id,shop_id) DO UPDATE SET start_cents=excluded.start_cents,end_cents=excluded.end_cents,proof_versions_json=excluded.proof_versions_json,status=excluded.status,version=excluded.version,updated_at=excluded.updated_at,actor_id=excluded.actor_id",
        (shift_id, shop_id, body.start_cents, body.end_cents, dumps(body.proof_versions), "checked" if body.action == "confirm" else "pending", body.version + 1, now, actor["id"]))
    conn.execute("""INSERT INTO review_shop_amounts
        (shift_id,shop_id,start_shipped_cents,start_traded_cents,end_shipped_cents,end_traded_cents)
        VALUES(?,?,?,?,?,?) ON CONFLICT(shift_id,shop_id) DO UPDATE SET
        start_shipped_cents=excluded.start_shipped_cents,start_traded_cents=excluded.start_traded_cents,
        end_shipped_cents=excluded.end_shipped_cents,end_traded_cents=excluded.end_traded_cents""",
        (shift_id, shop_id, *parts))
    conn.execute("UPDATE schedules SET work_started=1 WHERE id=?", (shift_id,))
    after = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (shift_id, shop_id)).fetchone()
    event(conn, "review_events", "entity_type,entity_id,actor_id,reason,before_json,after_json", ("shop", shift_id + "/" + shop_id, actor["id"], body.reason, dumps(before) if before else None, dumps(review_document(conn, after))))
    return detail(conn, actor, shift_id)


def review_business(conn, actor, entry_id, body):
    row = conn.execute("SELECT * FROM business_entries WHERE id=?", (entry_id,)).fetchone()
    if not row:
        raise AppError("NOT_FOUND", 404, "分类业务不存在")
    status = "confirmed" if body.action == "confirm" else "pending"
    rejected = business.rejection(conn, entry_id)
    expected = "confirmed" if body.action == "reset" and not rejected else "pending"
    if row["version"] != body.version or row["checked_status"] != expected:
        raise AppError("REVIEW_CONFLICT", 409, "业务版本或核对状态已变化")
    if rejected and body.action != "reset":
        raise AppError("REVIEW_CONFLICT", 409, "业务未通过，请待修正重交后再审核")
    if any(m3_common.get_shift(conn, row[key])["status"] != "active" for key in ("source_shift_id", "target_shift_id")):
        raise AppError("REVIEW_CONFLICT", 409, "业务关联班次已取消")
    before = {**business._base_item(conn, row), **rejected}
    if rejected:
        conn.execute("DELETE FROM business_rejections WHERE entry_id=?", (entry_id,))
    if body.action == "reject":
        conn.execute("INSERT INTO business_rejections(entry_id,reason,rejected_at,actor_id) VALUES(?,?,?,?)",
                     (entry_id, body.reason, m3_common.now_epoch(), actor["id"]))
    conn.execute("UPDATE business_entries SET checked_status=?,version=version+1,updated_at=? WHERE id=?", (status, m3_common.now_epoch(), entry_id))
    after = conn.execute("SELECT * FROM business_entries WHERE id=?", (entry_id,)).fetchone()
    snapshot = {**business._base_item(conn, after), **business.rejection(conn, entry_id), "action": body.action}
    event(conn, "review_events", "entity_type,entity_id,actor_id,reason,before_json,after_json", ("business", entry_id, actor["id"], body.reason, dumps(before), dumps(snapshot)))
    return {"entry": business_item(conn, actor, after)}
