"""Business attribution and projections, independent of the legacy harness."""
from decimal import Decimal
import json

from app.core.errors import AppError
from app.services import m3_common
from app.services.m3_authz import can_access_own_artifact, can_access_shop_window
from app.services.schedules import epoch_iso, schedule_item, shift_times


KINDS = {
    "refund": ("退款", "refund"), "transfer": ("转账", "transfer"),
    "usedDeposit": ("顾客用存款", "commission"), "deposit": ("顾客存款", "deposit"),
    "cost": ("成本", "cost"), "afterSales": ("售后", "afterSales"),
}


def _associated(conn, actor, row):
    target = m3_common.get_shift(conn, row["target_shift_id"])
    return can_access_own_artifact(actor, kind="business", row=row, target_shift=target)


def can_read_entry(conn, actor, row):
    return _associated(conn, actor, row) or can_access_shop_window(conn, actor, row["shop_id"])


def _base_item(conn, row):
    source = m3_common.get_shift(conn, row["source_shift_id"])
    target = m3_common.get_shift(conn, row["target_shift_id"])
    attribution = conn.execute("SELECT mode FROM business_attribution WHERE entry_id=?", (row["id"],)).fetchone()
    return {
        "id": row["id"], "attributionMode": attribution["mode"] if attribution else "manual",
        "sourceShiftId": row["source_shift_id"], "targetShiftId": row["target_shift_id"],
        "sourceShift": m3_common.shift_brief(conn, source, {row["shop_id"]}),
        "targetShift": m3_common.shift_brief(conn, target, {row["shop_id"]}),
        "shopId": row["shop_id"], "shopName": conn.execute("SELECT name FROM shops WHERE id=?", (row["shop_id"],)).fetchone()[0],
        "submitterId": row["submitter_id"], "submitterName": conn.execute("SELECT name FROM users WHERE id=?", (row["submitter_id"],)).fetchone()[0],
        "type": row["type"], "typeLabel": KINDS[row["type"]][0], "formulaModule": KINDS[row["type"]][1],
        "amountCents": row["amount_cents"], "occurredAt": row["occurred_at"],
        "fileIds": json.loads(row["files_json"]), "note": row["note"],
        "firstSubmittedAt": epoch_iso(row["first_submitted_at"]),
        "editExpiresAt": epoch_iso(row["first_submitted_at"] + 86400),
        "updatedAt": epoch_iso(row["updated_at"]), "version": row["version"],
        "checkedStatus": row["checked_status"],
    }


def _public_history(snapshot):
    """Allowlist both old and new history records; legacy money is converted once."""
    if snapshot is None:
        return None
    result = {key: snapshot[key] for key in (
        "id", "attributionMode", "sourceShiftId", "targetShiftId", "shopId", "shopName",
        "submitterId", "submitterName", "type", "typeLabel", "formulaModule", "amountCents",
        "occurredAt", "fileIds", "note", "firstSubmittedAt", "editExpiresAt", "updatedAt", "version", "checkedStatus",
    ) if key in snapshot}
    if "amountCents" not in result and "amount" in snapshot:
        result["amountCents"] = int(Decimal(str(snapshot["amount"])) * 100)
    if "typeLabel" not in result and "typeName" in snapshot:
        result["typeLabel"] = snapshot["typeName"]
    if "fileIds" not in result and "files" in snapshot:
        result["fileIds"] = snapshot["files"]
    for key in ("firstSubmittedAt", "updatedAt"):
        if isinstance(result.get(key), (int, float)):
            result[key] = epoch_iso(result[key])
    for new, old in (("sourceShift", "source"), ("targetShift", "target")):
        shift = snapshot.get(new, snapshot.get(old))
        if shift:
            brief = {key: shift[key] for key in (
                "id", "date", "slot", "employeeId", "employeeName", "shopIds", "shopNames", "status", "startsAt", "endsAt",
            ) if key in shift}
            result[new] = m3_common.restrict_shift(brief, {snapshot["shopId"]})
    return result


def rejection(conn, entry_id):
    rejected = conn.execute("SELECT reason,rejected_at FROM business_rejections WHERE entry_id=?",
                            (entry_id,)).fetchone()
    return {"rejectionReason": rejected["reason"], "rejectedAt": epoch_iso(rejected["rejected_at"])} if rejected else {}


def entry_item(conn, actor, row):
    result = _base_item(conn, row)
    if actor["role"] == "manager" or actor["id"] == row["submitter_id"]:
        result.update(rejection(conn, row["id"]))
    source = m3_common.get_shift(conn, row["source_shift_id"])
    target = m3_common.get_shift(conn, row["target_shift_id"])
    result["canEdit"] = source["status"] == target["status"] == "active" and (
        actor["role"] == "manager" or row["submitter_id"] == actor["id"] and m3_common.now_epoch() < row["first_submitted_at"] + 86400
    )
    result["history"] = []
    if _associated(conn, actor, row):
        for history in conn.execute(
            "SELECT v.*,u.name FROM business_versions v JOIN users u ON u.id=v.actor_id WHERE v.entry_id=? ORDER BY v.id DESC", (row["id"],),
        ):
            result["history"].append({
                "actorName": history["name"], "reason": history["reason"], "createdAt": epoch_iso(history["created_at"]),
                "before": _public_history(json.loads(history["before_json"]) if history["before_json"] else None),
                "after": _public_history(json.loads(history["after_json"])),
            })
    return result


def shift_business_entries(conn, actor, shift_id):
    shift = m3_common.get_shift(conn, shift_id)
    assigned = set(json.loads(shift["shop_ids_json"]))
    allowed = {shop for shop in assigned if can_access_shop_window(conn, actor, shop)}
    if actor["role"] == "manager" or shift["employee_id"] == actor["id"]:
        allowed |= assigned
    rows = [row for row in conn.execute(
        "SELECT * FROM business_entries WHERE source_shift_id=? OR target_shift_id=? ORDER BY first_submitted_at DESC,id", (shift_id, shift_id),
    ) if can_read_entry(conn, actor, row)]
    allowed |= {row["shop_id"] for row in rows}
    if not allowed:
        raise AppError("SHOP_WINDOW_FORBIDDEN", 403, "无本人关联业务")
    selected = m3_common.restrict_shift(schedule_item(conn, shift), allowed)
    start_shops = {row["shop_id"] for row in conn.execute("SELECT shop_id FROM proofs WHERE shift_id=? AND phase='start'", (shift_id,))} & allowed
    return {"shift": selected, "defaultShopIds": [shop for shop in selected["shopIds"] if not start_shops or shop in start_shops],
            "serverNowEpochMs": m3_common.epoch_ms(), "items": [entry_item(conn, actor, row) for row in rows]}


def window_targets(conn, shop_id, at, max_work_id):
    """An employee's first actual click opens a window across merged shops."""
    latest = {}
    for row in conn.execute(
        """SELECT s.*,MIN(w.entered_at) AS actual_start,MIN(w.id) AS first_entry
           FROM schedules s JOIN work_entries w ON w.shift_id=s.id
           WHERE w.entered_at<=? AND w.id<=? GROUP BY s.id
           ORDER BY actual_start DESC,first_entry DESC""", (at, max_work_id),
    ):
        latest.setdefault(row["employee_id"], row)
    return [row for row in latest.values() if row["status"] == "active" and shop_id in json.loads(row["shop_ids_json"])]


def _has_source_checkin(conn, source, shop_id):
    return conn.execute(
        "SELECT 1 FROM work_entries WHERE shift_id=? AND shop_id=? AND employee_id=?",
        (source["id"], shop_id, source["employee_id"]),
    ).fetchone() is not None


def recent_employee_shifts(conn, source, shop_id):
    """Limit by shifts before deduplicating people; never expand the history window."""
    source_start = shift_times(source["date"], source["slot"])[0]
    now = m3_common.now_iso()
    previous = []
    for row in conn.execute("SELECT * FROM schedules WHERE status='active' AND date<=?", (source["date"],)):
        starts_at = shift_times(row["date"], row["slot"])[0]
        if shop_id in json.loads(row["shop_ids_json"]) and starts_at < source_start and starts_at <= now:
            previous.append((starts_at, row["id"], row))
    previous.sort(key=lambda item: (item[0], item[1]), reverse=True)
    employees = {source["employee_id"]}
    targets = [source]
    for _, _, row in previous[:3]:
        if row["employee_id"] not in employees:
            employees.add(row["employee_id"])
            targets.append(row)
    return targets


def _recent_employee_targets(conn, actor, source, shop_id, entry):
    owns_source = source["employee_id"] == actor["id"]
    submits_entry = entry is not None and entry["submitter_id"] == actor["id"]
    if (source["status"] != "active" or not (actor["role"] == "manager" or owns_source or submits_entry)
            or not _has_source_checkin(conn, source, shop_id)):
        return []
    targets = recent_employee_shifts(conn, source, shop_id)
    if entry and entry["target_shift_id"] not in {row["id"] for row in targets}:
        # Keep a saved target even after a roster correction shifts the 3-shift window.
        target = m3_common.get_shift(conn, entry["target_shift_id"])
        if shop_id in json.loads(target["shop_ids_json"]):
            targets.append(target)
    return [{"employeeId": row["employee_id"],
             "employeeName": conn.execute("SELECT name FROM users WHERE id=?", (row["employee_id"],)).fetchone()[0],
             "targetShiftId": row["id"]} for row in targets]


def business_targets(conn, actor, shift_id, shop_id, date, entry_id=None):
    from app.services.public_weeks import can_select
    source = m3_common.get_shift(conn, shift_id)
    if shop_id not in json.loads(source["shop_ids_json"]):
        raise AppError("VALIDATION_ERROR", 422, "该店铺不属于源班次")
    entry = conn.execute("SELECT * FROM business_entries WHERE id=?", (entry_id,)).fetchone() if entry_id else None
    if entry and (entry["source_shift_id"] != shift_id or entry["shop_id"] != shop_id):
        raise AppError("VALIDATION_ERROR", 422, "业务与源班次或店铺不一致")
    if entry and not can_read_entry(conn, actor, entry):
        raise AppError("SHOP_WINDOW_FORBIDDEN", 403, "无权查看该笔业务")
    if not (actor["role"] == "manager" or source["employee_id"] == actor["id"] or
            can_access_shop_window(conn, actor, shop_id) or entry and _associated(conn, actor, entry)):
        raise AppError("SHOP_WINDOW_FORBIDDEN", 403, "无权访问该店的源班次")
    at = entry["first_submitted_at"] if entry else m3_common.now_epoch()
    maximum = conn.execute("SELECT COALESCE(MAX(id),0) FROM work_entries").fetchone()[0]
    if entry:
        frozen = conn.execute("SELECT max_work_id FROM business_attribution WHERE entry_id=?", (entry_id,)).fetchone()
        if frozen:
            maximum = frozen["max_work_id"]
    by_date = [row for row in conn.execute("SELECT * FROM schedules WHERE date=? AND status='active' ORDER BY slot,id", (date,))
               if shop_id in json.loads(row["shop_ids_json"])]
    existing = entry['target_shift_id'] if entry else None
    allowed = lambda row: can_select(conn,actor,row,existing_target_id=existing)
    window = [row for row in window_targets(conn, shop_id, at, maximum) if allowed(row)]
    by_date = [row for row in by_date if allowed(row)]
    if entry:
        target = m3_common.get_shift(conn,existing)
        if target['status']=='active' and target['id'] not in [r['id'] for r in by_date]:
            by_date.append(target)
    return {"date": date, "attributionAt": epoch_iso(at),
            "windowShifts": [m3_common.shift_brief(conn, row, {shop_id}) for row in window],
            "dateShifts": [m3_common.shift_brief(conn, row, {shop_id}) for row in by_date],
            "recentEmployeeTargets": _recent_employee_targets(conn, actor, source, shop_id, entry)}


def authorize_upload(conn, actor, entry_id, source_shift_id, shop_id):
    old = conn.execute("SELECT * FROM business_entries WHERE id=?", (entry_id,)).fetchone()
    source = m3_common.get_shift(conn, source_shift_id)
    can_access_own_artifact(actor, kind="business", row=old, shift=source, write=True, now_epoch=m3_common.now_epoch())
    if old and old["source_shift_id"] != source_shift_id:
        raise AppError("VALIDATION_ERROR", 422, "原提交班次不能更换")
    if source["status"] != "active":
        raise AppError("BUSINESS_CONFLICT", 409, "原班次已取消")
    if shop_id not in json.loads(source["shop_ids_json"]):
        raise AppError("VALIDATION_ERROR", 422, "该店铺不属于原提交班次")
    if actor["role"] == "employee" and (old is None or old["shop_id"] != shop_id) and conn.execute(
        "SELECT 1 FROM work_entries WHERE shift_id=? AND shop_id=? AND employee_id=? AND exited_at IS NOT NULL",
        (source_shift_id, shop_id, actor["id"]),
    ).fetchone():
        raise AppError("BUSINESS_CONFLICT", 409, "本店已下班，不能新增本班业务")
    return old, source


def check_write_access(conn, actor, entry_id, source_shift_id):
    """Revalidate the actual artifact owner before examining a cached intent.

    Immutable source and target/window validation belong to a new mutation.
    An altered retry must reach the fingerprint check after live authorization.
    """
    old = conn.execute("SELECT * FROM business_entries WHERE id=?", (entry_id,)).fetchone()
    source = m3_common.get_shift(conn, old["source_shift_id"] if old else source_shift_id)
    can_access_own_artifact(actor, kind="business", row=old, shift=source, write=True, now_epoch=m3_common.now_epoch())


def authorize_save(conn, actor, entry_id, body):
    old, source = authorize_upload(conn, actor, entry_id, body.source_shift_id, body.shop_id)
    maximum = conn.execute("SELECT COALESCE(MAX(id),0) FROM work_entries").fetchone()[0]
    stored = conn.execute("SELECT max_work_id FROM business_attribution WHERE entry_id=?", (entry_id,)).fetchone()
    if stored:
        maximum = stored["max_work_id"]
    target = conn.execute("SELECT * FROM schedules WHERE id=?", (body.target_shift_id,)).fetchone()
    if target is None or target["status"] != "active" or body.shop_id not in json.loads(target["shop_ids_json"]):
        raise AppError("BUSINESS_CONFLICT", 409, "归属班次不可用")
    if body.attribution_mode == "recent":
        if not _has_source_checkin(conn, source, body.shop_id):
            raise AppError("BUSINESS_CONFLICT", 409, "请先在本班该门店打卡，再选择计薪员工")
        available = {row["id"] for row in recent_employee_shifts(conn, source, body.shop_id)}
        if old:
            available.add(old["target_shift_id"])
        if target["id"] not in available or body.target_employee_id != target["employee_id"]:
            raise AppError("BUSINESS_CONFLICT", 409, "所选员工不在本店前3班中，请刷新员工列表后重试")
    else:
        from app.services.public_weeks import can_select
        if not can_select(conn,actor,target,existing_target_id=old['target_shift_id'] if old else None):
            raise AppError('FORBIDDEN',403,'计薪归属班次所在周尚未公开')
    if body.attribution_mode == "window":
        at = old["first_submitted_at"] if old else m3_common.now_epoch()
        available = next((row for row in window_targets(conn, body.shop_id, at, maximum)
                          if row["employee_id"] == body.target_employee_id), None)
        if available is None or available["id"] != target["id"]:
            raise AppError("BUSINESS_CONFLICT", 409, "实际上班归属窗口不可用或已变化")
    return old, source, target, maximum


def _review_snapshot(conn, row):
    """Keep the pre-existing review event vocabulary at this compatibility edge."""
    item = _base_item(conn, row)
    result = {key: value for key, value in item.items() if key not in {
        "sourceShift", "targetShift", "typeLabel", "amountCents", "fileIds", "editExpiresAt",
    }}
    result.update(source=schedule_item(conn, m3_common.get_shift(conn, row["source_shift_id"])),
                  target=schedule_item(conn, m3_common.get_shift(conn, row["target_shift_id"])),
                  typeName=item["typeLabel"], amount=row["amount_cents"] / 100, files=item["fileIds"],
                  firstSubmittedAt=row["first_submitted_at"], updatedAt=row["updated_at"])
    return result


def save_entry(conn, actor, entry_id, body, context):
    old, source, target, maximum = context
    if body.version != (old["version"] if old else 0):
        raise AppError("VERSION_CONFLICT", 409, "业务已更新，请刷新后重试")
    if old and not body.reason.strip():
        raise AppError("VALIDATION_ERROR", 422, "修改业务必须填写原因")
    for file_id in body.file_ids:
        asset = conn.execute("SELECT * FROM proof_files WHERE id=?", (file_id,)).fetchone()
        if asset is None or (asset["phase"], asset["shift_id"], asset["shop_id"]) != (
            "business:" + entry_id, body.source_shift_id, body.shop_id,
        ):
            raise AppError("VALIDATION_ERROR", 422, "图片不属于本笔业务、班次或店铺")
        # Unpublished uploads stay private even when a user guesses their ids.
        published = old is not None and file_id in json.loads(old["files_json"])
        if not published and actor["role"] != "manager" and asset["uploader_id"] != actor["id"]:
            raise AppError("FORBIDDEN", 403, "不可引用其他人的草稿图片")
    now = m3_common.now_epoch()
    if body.occurred_at is None:
        body = body.model_copy(update={'occurred_at': old['occurred_at'] if old else epoch_iso(now)})
    before = _base_item(conn, old) if old else None
    review_before = _review_snapshot(conn, old) if old and old["checked_status"] == "confirmed" else None
    if old:
        rejected = rejection(conn, entry_id)
        if rejected:
            before.update(rejected)
            conn.execute("DELETE FROM business_rejections WHERE entry_id=?", (entry_id,))
        conn.execute(
            """UPDATE business_entries SET target_shift_id=?,shop_id=?,type=?,amount_cents=?,occurred_at=?,
               files_json=?,note=?,updated_at=?,version=version+1,checked_status='pending' WHERE id=?""",
            (target["id"], body.shop_id, body.type, body.amount_cents, body.occurred_at,
             json.dumps(body.file_ids), body.note, now, entry_id),
        )
    else:
        conn.execute(
            """INSERT INTO business_entries(id,source_shift_id,target_shift_id,shop_id,submitter_id,type,amount_cents,
               occurred_at,files_json,note,first_submitted_at,updated_at,version,checked_status)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,'pending')""",
            (entry_id, source["id"], target["id"], body.shop_id, actor["id"], body.type, body.amount_cents,
             body.occurred_at, json.dumps(body.file_ids), body.note, now, now),
        )
    conn.execute(
        """INSERT INTO business_attribution(entry_id,mode,max_work_id) VALUES (?,?,?)
           ON CONFLICT(entry_id) DO UPDATE SET mode=excluded.mode""", (entry_id, body.attribution_mode, maximum),
    )
    for shift_id in {source["id"], target["id"]}:
        conn.execute("UPDATE schedules SET work_started=1,version=version+1 WHERE id=? AND work_started=0", (shift_id,))
    row = conn.execute("SELECT * FROM business_entries WHERE id=?", (entry_id,)).fetchone()
    after = _base_item(conn, row)
    if review_before:
        conn.execute(
            "INSERT INTO review_events(entity_type,entity_id,actor_id,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?)",
            ("business", entry_id, actor["id"], "业务内容变化，原核对失效", json.dumps(review_before, ensure_ascii=False),
             json.dumps(_review_snapshot(conn, row), ensure_ascii=False), now),
        )
    conn.execute(
        "INSERT INTO business_versions(entry_id,actor_id,reason,before_json,after_json,created_at) VALUES (?,?,?,?,?,?)",
        (entry_id, actor["id"], body.reason.strip() or "首次录入业务", json.dumps(before, ensure_ascii=False),
         json.dumps(after, ensure_ascii=False), now),
    )
    return before, after, row


def file_row(conn, actor, file_id):
    asset = conn.execute("SELECT * FROM proof_files WHERE id=?", (file_id,)).fetchone()
    if asset is None or not asset["phase"].startswith("business:"):
        raise AppError("NOT_FOUND", 404, "业务图片不存在")
    entry_id = asset["phase"].split(":", 1)[1]
    entry = conn.execute("SELECT * FROM business_entries WHERE id=?", (entry_id,)).fetchone()
    published = entry is not None and file_id in json.loads(entry["files_json"])
    if not published:
        if actor["role"] != "manager" and asset["uploader_id"] != actor["id"]:
            raise AppError("FORBIDDEN", 403, "草稿图片仅上传者和店长可读")
    elif not can_read_entry(conn, actor, entry):
        raise AppError("SHOP_WINDOW_FORBIDDEN", 403, "已退出该店最近4人窗口")
    return asset
