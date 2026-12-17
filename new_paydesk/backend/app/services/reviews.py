"""Manager review state backed by the existing M3 proof/business records."""
from collections import defaultdict
import json

from app.core.errors import AppError
from app.services import business, m3_common, proofs, wecom_events
from app.services.m4_common import dumps, event, history, manager_business_item, money, shop_name
from app.services.schedules import epoch_iso, schedule_item, schedule_items


AMOUNT_PARTS = ("shipped", "traded", "extra")


def amount_parts(conn, shift_id, shop_id):
    row = conn.execute("SELECT * FROM review_shop_amounts WHERE shift_id=? AND shop_id=?",
                       (shift_id, shop_id)).fetchone()
    parts = {}
    for phase in ("start", "end"):
        for kind in AMOUNT_PARTS:
            parts[phase + kind.title() + "Cents"] = row[f"{phase}_{kind}_cents"] if row else None
        parts[phase + "ExtraItems"] = json.loads(row[f"{phase}_extra_items_json"]) if row else []
    return parts


def review_document(conn, row):
    if row is None:
        return None
    return {**amount_parts(conn, row["shift_id"], row["shop_id"]),
            "startCents": row["start_cents"], "endCents": row["end_cents"],
            "proofVersions": json.loads(row["proof_versions_json"]), "status": row["status"],
            "version": row["version"], "updatedAt": epoch_iso(row["updated_at"])}


def business_item(conn, actor, row, shift_id=None):
    review_shift = row["source_shift_id"] if row["type"] == "salaryTransfer" else row["target_shift_id"]
    return {**manager_business_item(conn, row), **business.rejection(conn, row["id"]),
            "isAttributedToShift": shift_id is None or review_shift == shift_id,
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
        "SELECT * FROM active_business_entries WHERE source_shift_id=? OR review_shift_id=? ORDER BY id", (shift_id, shift_id))]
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
    for entry in conn.execute(f"""SELECT b.review_shift_id,b.shop_id,b.checked_status,r.entry_id AS rejected
        FROM active_business_entries b LEFT JOIN business_rejections r ON r.entry_id=b.id
        WHERE b.review_shift_id IN ({placeholders})""", ids):
        entries[entry["review_shift_id"]].append(entry)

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


def _phase_amounts(body, before, phase):
    fields = [f"{phase}_{kind}_cents" for kind in AMOUNT_PARTS]
    amounts = [getattr(body, field) for field in fields]
    total = getattr(body, phase + "_cents")
    items_field = phase + "_extra_items"
    items = [item.model_dump(mode="json", by_alias=True) for item in getattr(body, items_field)]
    if before:
        old_amounts = [before[phase + kind.title() + "Cents"] for kind in AMOUNT_PARTS]
        old_items = before[phase + "ExtraItems"]
        old_total = before[phase + "Cents"]
        totals_only = body.model_fields_set.isdisjoint(fields)
        same_total_only = totals_only and total == old_total
        if old_items and items_field not in body.model_fields_set:
            # Pre-list clients can undo/reconfirm the previous review. Their local
            # three-field total does not include the unseen items, so retain ours.
            same_parts = not totals_only and amounts == old_amounts and (total is None) == (old_total is None)
            if not (same_total_only or same_parts):
                raise AppError("REVIEW_CONFLICT", 409, "此凭证含额外项目，请刷新页面后核对全部金额")
            return old_total, old_amounts, dumps(old_items)
        if same_total_only and items == old_items:
            amounts = old_amounts
    item_sum = money(sum(item["amountCents"] for item in items), "额外项目合计")
    money((getattr(body, phase + "_extra_cents") or 0) + item_sum, "额外金额合计")
    return total, amounts, dumps(items)


def save_shop(conn, actor, shift_id, shop_id, body, *, settings):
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
    start, start_parts, start_items = _phase_amounts(body, before, "start")
    end, end_parts, end_items = _phase_amounts(body, before, "end")
    now = m3_common.now_epoch()
    conn.execute("INSERT INTO review_shops(shift_id,shop_id,start_cents,end_cents,proof_versions_json,status,version,updated_at,actor_id) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(shift_id,shop_id) DO UPDATE SET start_cents=excluded.start_cents,end_cents=excluded.end_cents,proof_versions_json=excluded.proof_versions_json,status=excluded.status,version=excluded.version,updated_at=excluded.updated_at,actor_id=excluded.actor_id",
        (shift_id, shop_id, start, end, dumps(body.proof_versions), "checked" if body.action == "confirm" else "pending", body.version + 1, now, actor["id"]))
    conn.execute("""INSERT INTO review_shop_amounts
        (shift_id,shop_id,start_shipped_cents,start_traded_cents,start_extra_cents,
         end_shipped_cents,end_traded_cents,end_extra_cents,start_extra_items_json,end_extra_items_json)
        VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(shift_id,shop_id) DO UPDATE SET
        start_shipped_cents=excluded.start_shipped_cents,start_traded_cents=excluded.start_traded_cents,
        start_extra_cents=excluded.start_extra_cents,
        end_shipped_cents=excluded.end_shipped_cents,end_traded_cents=excluded.end_traded_cents,
        end_extra_cents=excluded.end_extra_cents,
        start_extra_items_json=excluded.start_extra_items_json,end_extra_items_json=excluded.end_extra_items_json""",
        (shift_id, shop_id, *start_parts, *end_parts, start_items, end_items))
    conn.execute("UPDATE schedules SET work_started=1 WHERE id=?", (shift_id,))
    after = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (shift_id, shop_id)).fetchone()
    saved = review_document(conn, after)
    event(conn, "review_events", "entity_type,entity_id,actor_id,reason,before_json,after_json", ("shop", shift_id + "/" + shop_id, actor["id"], body.reason, dumps(before) if before else None, dumps(saved)))
    wecom_events.review_extras(conn, settings, shift_id, shop_id, before, saved, now)
    return detail(conn, actor, shift_id)


def _apply_salary_review(conn, actor, entry, action, now):
    """The decision, both wage effects and their audit trail share one write transaction."""
    if action == "reset" and entry["checkedStatus"] == "confirmed":
        result = conn.execute(
            """UPDATE salary_transfer_postings SET reversed_at=?,reversed_by=?
               WHERE entry_id=? AND approval_version=? AND reversed_at IS NULL""",
            (now, actor["id"], entry["id"], entry["version"]),
        )
        if result.rowcount != 1:
            raise AppError("REVIEW_CONFLICT", 409, "调薪记录已变化，请刷新后整笔撤销")
    elif action == "confirm":
        source, peer = entry["sourceShift"], entry["salaryPeer"]
        sender_id = entry["submitterId"]
        if (sender_id != source["employeeId"] or not peer
                or not business.eligible_salary_peer(conn, peer["employeeId"], sender_id)
                or entry["salaryDirection"] not in ("senderPlus", "senderMinus")
                or entry["shopId"] not in source["shopIds"]):
            raise AppError("REVIEW_CONFLICT", 409, "调薪双方、方向或门店已变化，请重新核实")
        signed = entry["amountCents"] * (1 if entry["salaryDirection"] == "senderPlus" else -1)
        conn.execute(
            """INSERT INTO salary_transfer_postings
               (entry_id,approval_version,shop_id,date,sender_id,peer_id,sender_name,peer_name,
                sender_cents,approved_by,approved_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
            (entry["id"], entry["version"] + 1, entry["shopId"], source["date"],
             sender_id, peer["employeeId"], entry["submitterName"], peer["employeeName"],
             signed, actor["id"], now),
        )


def review_business(conn, actor, entry_id, body, *, settings):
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
    if before["withdrawnAt"] is not None:
        raise AppError("REVIEW_CONFLICT", 409, "该业务已撤回，不能继续核对")
    now = m3_common.now_epoch()
    if row["type"] == "salaryTransfer":
        _apply_salary_review(conn, actor, before, body.action, now)
    if rejected:
        conn.execute("DELETE FROM business_rejections WHERE entry_id=?", (entry_id,))
    if body.action == "reject":
        conn.execute("INSERT INTO business_rejections(entry_id,reason,rejected_at,actor_id) VALUES(?,?,?,?)",
                     (entry_id, body.reason, m3_common.now_epoch(), actor["id"]))
    conn.execute("UPDATE business_entries SET checked_status=?,version=version+1,updated_at=? WHERE id=?", (status, now, entry_id))
    after = conn.execute("SELECT * FROM business_entries WHERE id=?", (entry_id,)).fetchone()
    snapshot = {**business._base_item(conn, after), **business.rejection(conn, entry_id), "action": body.action}
    wecom_events.business_event(conn, settings, before, snapshot, now, action=body.action)
    event(conn, "review_events", "entity_type,entity_id,actor_id,reason,before_json,after_json", ("business", entry_id, actor["id"], body.reason, dumps(before), dumps(snapshot)))
    return {"entry": business_item(conn, actor, after)}
