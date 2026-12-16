"""Append-only adjustment history with soft void and preserved employee names."""
from uuid import uuid4

from app.core.errors import AppError
from app.services import m3_common
from app.services.m4_common import check_month, dumps, event, history, money, person, shop_name, total
from app.services.schedules import epoch_iso


def get(conn, identifier):
    row = conn.execute("SELECT * FROM adjustments WHERE id=?", (identifier,)).fetchone()
    if not row:
        raise AppError("NOT_FOUND", 404, "奖惩记录不存在")
    return row


def can_modify(row):
    return not (row["type"] == "换号调薪" or row["voided"] or (row["legacy_locked"] and not row["source_record_id"]))


def item(conn, row, with_history=True):
    result = {"id": row["id"], "shopId": row["shop_id"], "shopName": shop_name(conn, row["shop_id"]),
        "employeeId": row["employee_id"], "employeeName": person(conn, row["employee_id"])["name"],
        "empNameSnapshot": row["emp_name_snapshot"], "date": row["date"], "month": row["month"],
        "type": row["type"], "nature": row["nature"], "amountCents": money(row["amount_cents"]),
        "signedAmountCents": row["amount_cents"] * (1 if row["nature"] == "bonus" else -1), "note": row["note"],
        "isHistorical": bool(row["is_historical"]), "legacyLocked": bool(row["legacy_locked"]), "version": row["version"],
        "voided": bool(row["voided"]), "voidedAt": epoch_iso(row["voided_at"]) if row["voided_at"] else None,
        "actorName": person(conn, row["actor_id"])["name"], "createdAt": epoch_iso(row["created_at"]), "updatedAt": epoch_iso(row["updated_at"])}
    if with_history:
        result["canModify"] = can_modify(row)
        result["history"] = history(conn, "adjustment_events", "e.adjustment_id=?", (row["id"],))
    return result


def listing(conn, month=None, shop_id=None, employee_id=None, nature=None, include_voided=False):
    if month:
        check_month(month)
    clauses, values = [], []
    for key, value in (("month", month), ("shop_id", shop_id), ("employee_id", employee_id), ("nature", nature)):
        if value is not None:
            clauses.append(key + "=?")
            values.append(value)
    if not include_voided:
        clauses.append("voided=0")
    rows = list(conn.execute("SELECT * FROM adjustments WHERE " + (" AND ".join(clauses) or "1=1") + " ORDER BY date DESC,id", values))
    active = [row for row in rows if not row["voided"]]
    bonus = total((row["amount_cents"] for row in active if row["nature"] == "bonus"), "奖金合计")
    deduction = total((row["amount_cents"] for row in active if row["nature"] == "deduction"), "扣款合计")
    return {"items": [item(conn, row) for row in rows], "summary": {"activeBonusCents": bonus, "activeDeductionCents": deduction,
        "netAdjustmentCents": money(bonus - deduction), "activeCount": len(active), "voidedCount": len(rows) - len(active)}}


def save(conn, actor, body, identifier=None, void=False):
    old = get(conn, identifier) if identifier else None
    if old and not can_modify(old):
        raise AppError("ADJUSTMENT_LOCKED", 409, "已作废或历史铁锁奖惩不能修改")
    if old and old["version"] != body.version:
        raise AppError("VERSION_CONFLICT", 409, "奖惩版本已变化，请刷新")
    before = item(conn, old, False) if old else None
    now = m3_common.now_epoch()
    if void:
        conn.execute("UPDATE adjustments SET voided=1,voided_at=?,version=version+1,actor_id=?,updated_at=? WHERE id=?", (now, actor["id"], now, identifier))
    else:
        employee = person(conn, body.employee_id)
        if employee["role"] != "employee" or employee["status"] != "approved":
            raise AppError("VALIDATION_ERROR", 422, "employeeId须为可用员工")
        shop_name(conn, body.shop_id)
        if conn.execute("SELECT status FROM shops WHERE id=?", (body.shop_id,)).fetchone()[0] != "active":
            raise AppError("VALIDATION_ERROR", 422, "shopId须为可用店铺")
        frozen_name = old["emp_name_snapshot"] if old and old["employee_id"] == body.employee_id else employee["name"]
        values = (body.shop_id, body.employee_id, frozen_name, body.date, body.date[:7], body.type, body.nature,
                  money(body.amount_cents), body.note, actor["id"], now)
        if old:
            conn.execute("UPDATE adjustments SET shop_id=?,employee_id=?,emp_name_snapshot=?,date=?,month=?,type=?,nature=?,amount_cents=?,note=?,actor_id=?,updated_at=?,version=version+1 WHERE id=?", (*values, identifier))
        else:
            identifier = "adjustment_" + uuid4().hex
            conn.execute("INSERT INTO adjustments(shop_id,employee_id,emp_name_snapshot,date,month,type,nature,amount_cents,note,actor_id,updated_at,id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", (*values, identifier, now))
    after = item(conn, get(conn, identifier), False)
    if old and old["source_record_id"]:
        import json
        from app.services.legacy_import import revise_finance_record
        from app.services.legacy_calculation import yuan
        source_record = conn.execute("SELECT source_json FROM m5_legacy_records WHERE id=?", (old["source_record_id"],)).fetchone()
        source = json.loads(source_record[0])
        updated = get(conn, identifier)
        source.update(date=updated["date"], type=updated["type"], nature=updated["nature"], amount=yuan(updated["amount_cents"]), note=updated["note"], empNameSnapshot=updated["emp_name_snapshot"])
        revise_finance_record(conn, actor, old["source_record_id"], source=source, reason=body.reason, voided=bool(updated["voided"]), shop_id=updated["shop_id"], employee_id=updated["employee_id"], expected_version=old["version"])
    event(conn, "adjustment_events", "adjustment_id,action,actor_id,reason,before_json,after_json",
          (identifier, "void" if void else "update" if old else "create", actor["id"], body.reason, dumps(before) if before else None, dumps(after)))
    return {"adjustment": item(conn, get(conn, identifier))}
