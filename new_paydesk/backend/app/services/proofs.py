"""Proof authorization, contract projections and atomic batch mutations."""
import json
import secrets

from app.core.audit import record_audit
from app.core.errors import AppError
from app.services import m3_common
from app.services.m3_authz import can_access_own_artifact, can_access_shop_window
from app.services.schedules import epoch_iso, schedule_item


def editable(conn, actor, shift_id, shop_id, phase):
    shift = m3_common.get_shift(conn, shift_id)
    if shop_id not in json.loads(shift["shop_ids_json"]):
        raise AppError("VALIDATION_ERROR", 422, "店铺不属于该班次")
    if shift["status"] != "active":
        raise AppError("PROOF_CONFLICT", 409, "排班已取消，不能提交材料")
    row = conn.execute("SELECT * FROM proofs WHERE shift_id=? AND shop_id=? AND phase=?",
                       (shift_id, shop_id, phase)).fetchone()
    can_access_own_artifact(actor, kind="proof", row=row, shift=shift, write=True)
    if row is None and actor['role'] == 'employee' and not conn.execute(
        'SELECT 1 FROM work_entries WHERE shift_id=? AND shop_id=? AND employee_id=?',
        (shift_id,shop_id,actor['id'])).fetchone():
        raise AppError('PROOF_CONFLICT',409,'请先完成本班本店上班打卡，再上传凭证')
    return shift, row


def can_read_proof(conn, actor, row):
    shift = m3_common.get_shift(conn, row["shift_id"])
    return can_access_own_artifact(actor, kind="proof", row=row, shift=shift) or can_access_shop_window(conn, actor, row["shop_id"])


def proof_document(row):
    if row is None:
        return None
    return {"id": row["id"], "shiftId": row["shift_id"], "shopId": row["shop_id"], "phase": row["phase"],
            "submitterId": row["submitter_id"], "mainFileId": row["main_file"],
            "extraFileIds": json.loads(row["extra_files"]), "note": row["note"],
            "firstSubmittedAt": epoch_iso(row["first_submitted_at"]),
            "editExpiresAt": epoch_iso(row["first_submitted_at"] + 86400),
            "updatedAt": epoch_iso(row["updated_at"]), "version": row["version"]}


def proof_item(conn, actor, row):
    shift = m3_common.get_shift(conn, row["shift_id"])
    own = can_access_own_artifact(actor, kind="proof", row=row, shift=shift)
    current = {p["phase"]: p["version"] for p in conn.execute(
        "SELECT phase,version FROM proofs WHERE shift_id=? AND shop_id=?", (row["shift_id"], row["shop_id"]))}
    review = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (row["shift_id"], row["shop_id"])).fetchone()
    checked = bool(review and review["status"] == "checked" and json.loads(review["proof_versions_json"]) == current)
    can_edit = shift["status"] == "active" and (actor["role"] == "manager" or
               actor["role"] == "employee" and row["submitter_id"] == actor["id"] and
               m3_common.now_epoch() < row["first_submitted_at"] + 86400)
    history = []
    if own:
        for version in conn.execute("SELECT v.*,u.name AS actor_name FROM proof_versions v JOIN users u ON u.id=v.actor_id "
                                    "WHERE v.proof_id=? ORDER BY v.id DESC", (row["id"],)):
            history.append({"actorName": version["actor_name"], "reason": version["reason"],
                            "createdAt": epoch_iso(version["created_at"]),
                            "before": json.loads(version["before_json"]) if version["before_json"] else None,
                            "after": json.loads(version["after_json"])})
    return {**proof_document(row),
            "shopName": conn.execute("SELECT name FROM shops WHERE id=?", (row["shop_id"],)).fetchone()["name"],
            "submitterName": conn.execute("SELECT name FROM users WHERE id=?", (row["submitter_id"],)).fetchone()["name"],
            "checkedStatus": "confirmed" if checked else "pending", "canEdit": can_edit, "history": history}


def shift_proofs(conn, actor, shift_id):
    shift = m3_common.get_shift(conn, shift_id)
    rows = list(conn.execute("SELECT * FROM proofs WHERE shift_id=? ORDER BY shop_id,phase", (shift_id,)))
    visible = [row for row in rows if can_read_proof(conn, actor, row)]
    own_shift = actor["role"] == "manager" or shift["employee_id"] == actor["id"]
    allowed = {shop for shop in json.loads(shift["shop_ids_json"]) if own_shift or can_access_shop_window(conn, actor, shop)}
    allowed.update(row["shop_id"] for row in visible)
    if not allowed:
        raise AppError("SHOP_WINDOW_FORBIDDEN", 403, "无权查看该店当班凭证")
    return {"shift": m3_common.restrict_shift(schedule_item(conn, shift), allowed),
            "serverNowEpochMs": m3_common.epoch_ms(), "items": [proof_item(conn, actor, row) for row in visible]}


def check_batch_access(conn, actor, body):
    return [editable(conn, actor, body.shift_id, item.shop_id, body.phase) for item in body.items]


def _review_document(row):
    return {"startCents": row["start_cents"],
            "endCents": row["end_cents"],
            "proofVersions": json.loads(row["proof_versions_json"]), "status": row["status"],
            "version": row["version"], "updatedAt": row["updated_at"]}


def invalidate_review(conn, actor, shift_id, shop_id, now):
    before = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (shift_id, shop_id)).fetchone()
    if before is None:
        return
    conn.execute("UPDATE review_shops SET status='pending',version=version+1,updated_at=?,actor_id=? WHERE shift_id=? AND shop_id=?",
                 (now, actor["id"], shift_id, shop_id))
    after = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (shift_id, shop_id)).fetchone()
    conn.execute("INSERT INTO review_events(entity_type,entity_id,actor_id,reason,before_json,after_json,created_at) VALUES(?,?,?,?,?,?,?)",
                 ("shop", shift_id + "/" + shop_id, actor["id"], "上下班材料变化，需重新核对；保留原填写金额",
                  json.dumps(_review_document(before), ensure_ascii=False), json.dumps(_review_document(after), ensure_ascii=False), now))


def save_batch(conn, actor, body, *, ip=None):
    contexts = check_batch_access(conn, actor, body)
    now = m3_common.now_epoch()
    saved_ids = []
    for item, (_, old) in zip(body.items, contexts):
        if item.version != (old["version"] if old else 0):
            raise AppError("VERSION_CONFLICT", 409, "材料已被修改，请重新打开后提交")
        if old is not None and not item.reason.strip():
            raise AppError("VALIDATION_ERROR", 422, "修改材料必须填写原因")
        for file_id in [item.main_file_id, *item.extra_file_ids]:
            asset = conn.execute("SELECT * FROM proof_files WHERE id=?", (file_id,)).fetchone()
            if asset is None or (asset["shift_id"], asset["shop_id"], asset["phase"]) != (body.shift_id, item.shop_id, body.phase):
                raise AppError("VALIDATION_ERROR", 422, "图片不属于该班次、店铺和阶段")
            if asset["uploader_id"] != actor["id"] and actor["role"] != "manager":
                published = old and file_id in [old["main_file"], *json.loads(old["extra_files"])]
                if not published:
                    raise AppError("FORBIDDEN", 403, "无权使用他人草稿图片")
        proof_id = old["id"] if old else "proof_" + secrets.token_hex(12)
        before = proof_document(old)
        if old:
            conn.execute("UPDATE proofs SET main_file=?,extra_files=?,note=?,updated_at=?,version=version+1 WHERE id=?",
                         (item.main_file_id, json.dumps(item.extra_file_ids), item.note, now, proof_id))
        else:
            conn.execute("INSERT INTO proofs VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                         (proof_id, body.shift_id, item.shop_id, body.phase, actor["id"], item.main_file_id,
                          json.dumps(item.extra_file_ids), item.note, now, now, 1))
        conn.execute("UPDATE schedules SET work_started=1,version=version+1 WHERE id=? AND work_started=0", (body.shift_id,))
        row = conn.execute("SELECT * FROM proofs WHERE id=?", (proof_id,)).fetchone()
        after = proof_document(row)
        reason = item.reason.strip() or "首次提交材料"
        conn.execute("INSERT INTO proof_versions(proof_id,actor_id,reason,before_json,after_json,created_at) VALUES(?,?,?,?,?,?)",
                     (proof_id, actor["id"], reason, json.dumps(before, ensure_ascii=False), json.dumps(after, ensure_ascii=False), now))
        invalidate_review(conn, actor, body.shift_id, item.shop_id, now)
        record_audit(conn, actor_id=actor["id"], action="proof.save", target_type="proof", target_id=proof_id,
                     reason=reason, before=before, after=after, ip=ip)
        saved_ids.append(proof_id)
    return {"proofs": [proof_item(conn, actor, conn.execute("SELECT * FROM proofs WHERE id=?", (identifier,)).fetchone()) for identifier in saved_ids]}


def file_row(conn, actor, file_id):
    if any(char in file_id for char in ("/", "\\", ":")):
        raise AppError("NOT_FOUND", 404, "图片不存在")
    row = conn.execute("SELECT * FROM proof_files WHERE id=? AND phase IN ('start','end')", (file_id,)).fetchone()
    if row is None:
        raise AppError("NOT_FOUND", 404, "凭证图片不存在")
    published = conn.execute("SELECT * FROM proofs WHERE shift_id=? AND shop_id=? AND phase=? AND "
                             "(main_file=? OR EXISTS(SELECT 1 FROM json_each(extra_files) WHERE value=?))",
                             (row["shift_id"], row["shop_id"], row["phase"], file_id, file_id)).fetchone()
    if published is None:
        if actor["role"] != "manager" and row["uploader_id"] != actor["id"]:
            raise AppError("FORBIDDEN", 403, "草稿图片仅上传人和店长可读")
    elif not can_read_proof(conn, actor, published):
        raise AppError("SHOP_WINDOW_FORBIDDEN", 403, "无权查看该材料")
    return row
