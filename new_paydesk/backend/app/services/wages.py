"""Monthly statements and payments; all mutations share the caller's transaction."""
import json
from decimal import Decimal

from app.core.errors import AppError
from app.services import adjustments, m3_common, payroll
from app.services.m4_common import check_month, digest, dumps, event, history, money, person, project_history, safe_amounts, shop_name, total
from app.services.schedules import epoch_iso


def source(conn, employee_id, month):
    check_month(month)
    employee = person(conn, employee_id)
    shifts, identities, issues = [], [], []
    for shift in conn.execute("SELECT * FROM schedules WHERE employee_id=? AND substr(date,1,7)=? AND status='active' ORDER BY date,slot,id", (employee_id, month)):
        doc = payroll.state(conn, shift, calculate=False)
        unit_issues = list(doc["issues"])
        if not doc["hasSnapshot"]:
            unit_issues.append("班次缺少逐店冻结工资快照")
        if doc["stale"]:
            unit_issues.append("班次工资快照已过期，须重新核算")
        shops = json.loads(shift["shop_ids_json"])
        shifts.append({"shiftId": shift["id"], "date": shift["date"], "slot": shift["slot"], "shopIds": shops,
            "shopNames": [shop_name(conn, shop) for shop in shops], "revision": doc["latestRevision"] or None,
            "amountCents": doc["totalSnapshotCents"], "shopAmounts": {unit["shopId"]: unit["latestSnapshot"]["calculation"]["amountCents"] if unit["latestSnapshot"] else None for unit in doc["shops"]},
            "stale": doc["stale"], "issues": unit_issues})
        identities.append({"shiftId": shift["id"], "sourceHash": doc["sourceHash"], "ready": not unit_issues,
            "snapshots": [{"id": unit["latestSnapshot"]["id"], "revision": unit["latestSnapshot"]["revision"], "sourceHash": unit["latestSnapshot"]["sourceHash"], "amountCents": unit["latestSnapshot"]["calculation"]["amountCents"]} for unit in doc["shops"] if unit["latestSnapshot"]]})
        issues.extend(shift["date"] + " " + problem for problem in unit_issues)
    historical_rows = list(conn.execute("SELECT * FROM m5_legacy_records WHERE kind='shifts' AND voided=0 AND employee_id=? AND substr(date,1,7)=? ORDER BY date,rowid", (employee_id, month)))
    historical_items = []
    for historic in historical_rows:
        frozen = json.loads(historic["calculation_json"])
        is_future = historic["date"] > m3_common.today_beijing()
        historical_items.append({"recordId": historic["id"], "version": historic["version"], "date": historic["date"], "shopId": historic["shop_id"],
            "calculatedCents": money(historic["calculated_cents"]), "inputState": frozen["inputState"], "rateSource": frozen["rateSource"], "formulaSource": frozen["formulaSource"], "isFuture": is_future})
        if historic["completion_state"] != "recorded": issues.append(historic["date"] + " 历史班次输入不完整，旧计算值不能直接确认")
        if is_future: issues.append(historic["date"] + " 历史班次日期在未来，不能直接确认")
        if any(item["date"] == historic["date"] and item["slot"] == historic["slot"] and historic["shop_id"] in item["shopIds"] for item in shifts):
            issues.append(historic["date"] + " 历史来源与新排班重叠，须先解决重复来源")
    historical_total = total((item["calculatedCents"] for item in historical_items), "历史计算工资")
    historical = {"historicalItems": historical_items, "historicalCalculatedCents": historical_total, "historicalRecordCount": len(historical_items),
        "historicalIncompleteCount": sum(item["inputState"] != "recorded" for item in historical_items), "historicalFutureCount": sum(item["isFuture"] for item in historical_items),
        "historicalCompletionStatus": "unknown", "historicalPublicationStatus": "unknown", "historicalPaymentStatus": "unknown"}
    rows = list(conn.execute("SELECT * FROM wage_adjustments WHERE employee_id=? AND month=? AND voided=0 ORDER BY id", (employee_id, month)))
    bonus = total((row["amount_cents"] for row in rows if row["nature"] == "bonus"), "月奖金合计")
    deduction = total((row["amount_cents"] for row in rows if row["nature"] == "deduction"), "月扣款合计")
    historical_units = {(row["date"], row["slot"], row["shop_id"]) for row in historical_rows}
    # A corrupt/older overlapping roster must not double-pay a shop. Preserve
    # the frozen historical unit, exclude that live unit and keep the conflict
    # warning above; other shops in the same cross-shop schedule still count.
    live_amounts = [amount for row in shifts if row["amountCents"] is not None
                    for sid, amount in row["shopAmounts"].items()
                    if amount is not None and (row["date"], row["slot"], sid) not in historical_units]
    commission = money(total(live_amounts, "月班次工资合计") + historical_total)
    linked = conn.execute("SELECT 1 FROM wages w LEFT JOIN wage_statements s ON w.id='statement_' || s.id AND s.employee_id=w.employee_id AND s.month=w.month AND s.published_at IS NOT NULL WHERE w.employee_id=? AND w.month=? AND s.id IS NULL LIMIT 1", (employee_id, month)).fetchone()
    if linked:
        issues.append("存在未关联公布单的旧工资，须先完成历史核验")
    published = conn.execute("SELECT * FROM wage_statements WHERE employee_id=? AND month=? AND published_at IS NOT NULL ORDER BY revision DESC LIMIT 1", (employee_id, month)).fetchone()
    if not shifts and not historical_items and not rows and not published:
        issues.append("本月没有可确认的工资来源")
    net = money(bonus - deduction, "月净奖扣")
    amount = total([commission, net], "月工资总额")
    fingerprint = {"employeeId": employee_id, "month": month, "shifts": identities,
        "adjustments": [{key: row[key] for key in ("id", "employee_id", "month", "date", "shop_id", "nature", "type", "amount_cents", "version")} for row in rows],
        "legacyUnlinked": bool(linked)}
    if historical_rows:
        fingerprint["historical"] = [{"id": row["id"], "version": row["version"], "contentHash": row["content_hash"], "calculatedCents": row["calculated_cents"]} for row in historical_rows]
    return {**historical, "employeeId": employee_id, "employeeName": employee["name"], "employeeStatus": employee["status"], "month": month,
        "shifts": shifts, "adjustments": [adjustments.item(conn, row) for row in rows], "shiftCommissionCents": commission,
        "bonusCents": bonus, "deductionCents": deduction, "netAdjustmentCents": net, "latestTotalCents": amount,
        "sourceHash": digest(fingerprint), "issues": issues, "canConfirmOrRefresh": not issues}


def statement_row(conn, identifier):
    row = conn.execute("SELECT * FROM wage_statements WHERE id=?", (identifier,)).fetchone()
    if not row:
        raise AppError("NOT_FOUND", 404, "工资单不存在")
    return row


def payment_item(conn, row):
    return {"id": row["id"], "statementId": row["statement_id"], "amountCents": money(row["amount_cents"]),
        "paidOn": row["paid_on"], "method": row["method"], "note": row["note"], "actorName": person(conn, row["actor_id"])["name"],
        "createdAt": epoch_iso(row["created_at"]), "voided": row["voided_at"] is not None,
        "voidedAt": epoch_iso(row["voided_at"]) if row["voided_at"] is not None else None}


def pending_is_stale(conn, row, current):
    if row["published_at"] is not None or row["cancelled_at"] is not None:
        return False
    base = conn.execute("SELECT id,target_total_cents FROM wage_statements WHERE employee_id=? AND month=? AND published_at IS NOT NULL ORDER BY revision DESC LIMIT 1", (row["employee_id"], row["month"])).fetchone()
    expected = money(current["latestTotalCents"] - (base["target_total_cents"] if base else 0), "当前应确认金额")
    return (not current["canConfirmOrRefresh"] or row["source_hash"] != current["sourceHash"] or
            row["target_total_cents"] != current["latestTotalCents"] or row["amount_cents"] != expected or
            row["base_statement_id"] != (base["id"] if base else None))


def statement_item(conn, row, current):
    stale = pending_is_stale(conn, row, current)
    payments = [payment_item(conn, payment) for payment in conn.execute("SELECT * FROM wage_payments WHERE statement_id=? ORDER BY id DESC", (row["id"],))]
    paid = total((payment["amountCents"] for payment in payments if not payment["voided"]), "本单累计发放")
    status = "published" if row["published_at"] is not None else "cancelled" if row["cancelled_at"] is not None else "stale" if stale else "pending"
    return {"id": row["id"], "employeeId": row["employee_id"], "month": row["month"], "revision": row["revision"], "kind": row["kind"],
        "status": status, "isStale": bool(stale), "baseStatementId": row["base_statement_id"], "amountCents": money(row["amount_cents"]),
        "targetTotalCents": money(row["target_total_cents"]), "sourceHash": row["source_hash"], "paidCents": paid,
        "remainingCents": money(row["amount_cents"] - paid), "recoveryRequired": row["amount_cents"] < 0,
        "version": row["version"], "actorName": person(conn, row["actor_id"])["name"], "reason": row["reason"],
        "createdAt": epoch_iso(row["created_at"]), "publishedAt": epoch_iso(row["published_at"]) if row["published_at"] is not None else None,
        "cancelledAt": epoch_iso(row["cancelled_at"]) if row["cancelled_at"] is not None else None,
        "snapshot": project_history(json.loads(row["snapshot_json"], parse_float=Decimal)), "payments": payments,
        "history": history(conn, "settlement_events", "e.statement_id=?", (row["id"],))}


def detail(conn, employee_id, month):
    current = source(conn, employee_id, month)
    rows = list(conn.execute("SELECT * FROM wage_statements WHERE employee_id=? AND month=? ORDER BY revision DESC", (employee_id, month)))
    statements = [statement_item(conn, row, current) for row in rows]
    published = [item for item in statements if item["status"] == "published"]
    pending = next((item for item in statements if item["status"] in {"pending", "stale"}), None)
    base = published[0] if published else None
    proposed = money(current["latestTotalCents"] - (base["targetTotalCents"] if base else 0), "待确认差额")
    return safe_amounts({**current, "latestRevision": max((row["revision"] for row in rows), default=0),
        "baseStatementId": base["id"] if base else None, "lastPublishedTargetCents": base["targetTotalCents"] if base else None,
        "proposedDiffCents": proposed, "hasUnconfirmedDiff": bool(base and proposed != 0 and (not pending or pending["isStale"])),
        "pendingStatementId": pending["id"] if pending else None, "pendingIsStale": bool(pending and pending["isStale"]),
        "publishedTotalCents": total((item["amountCents"] for item in published), "已公布合计"),
        "paidCents": total((item["paidCents"] for item in published), "月已发放合计"),
        "positiveRemainingCents": total((item["remainingCents"] for item in published if item["amountCents"] > 0), "月待发放"),
        "negativeRecoveryCents": total((item["amountCents"] for item in published if item["amountCents"] < 0), "月待回收"),
        "statements": statements})


def overview(conn, actor, month=None):
    if actor["role"] == "employee":
        values = [actor["id"]]
        sql = "SELECT * FROM wage_statements WHERE employee_id=? AND published_at IS NOT NULL"
        if month:
            sql += " AND month=?"
            values.append(check_month(month))
        rows = conn.execute(sql + " ORDER BY month DESC,revision", values)
        groups = {}
        for row in rows:
            item = groups.setdefault(row["month"], {"month": row["month"], "totalAmountCents": 0, "lastPublishedAt": None})
            item["totalAmountCents"] = money(item["totalAmountCents"] + money(row["amount_cents"]), "已公布月工资")
            stamp = epoch_iso(row["published_at"])
            if item["lastPublishedAt"] is None or stamp > item["lastPublishedAt"]:
                item["lastPublishedAt"] = stamp
        return {"role": "employee", "items": list(groups.values())}
    month = check_month(month or m3_common.today_beijing()[:7])
    identifiers = {row[0] for row in conn.execute("SELECT id FROM users WHERE role='employee' AND status='approved'")}
    for table, column in (("schedules", "substr(date,1,7)"), ("wage_adjustments", "month"), ("wage_statements", "month"), ("wages", "month")):
        identifiers.update(row[0] for row in conn.execute(f"SELECT DISTINCT employee_id FROM {table} WHERE {column}=?", (month,)))
    identifiers.update(row[0] for row in conn.execute("SELECT DISTINCT employee_id FROM m5_legacy_records WHERE kind='shifts' AND substr(date,1,7)=? AND voided=0", (month,)))
    items = []
    for identifier in sorted(identifiers):
        doc = detail(conn, identifier, month)
        pending = next((item for item in doc["statements"] if item["id"] == doc["pendingStatementId"]), None)
        brief = {key: pending[key] for key in ("id", "revision", "kind", "status", "isStale", "amountCents", "targetTotalCents", "version", "createdAt")} if pending else None
        fields = ("employeeId", "employeeName", "employeeStatus", "shiftCommissionCents", "bonusCents", "deductionCents", "netAdjustmentCents", "latestTotalCents", "sourceHash", "issues", "canConfirmOrRefresh", "publishedTotalCents", "lastPublishedTargetCents", "proposedDiffCents", "hasUnconfirmedDiff", "latestRevision", "paidCents", "positiveRemainingCents", "negativeRecoveryCents")
        historical_fields = ("historicalCalculatedCents", "historicalRecordCount", "historicalIncompleteCount", "historicalFutureCount", "historicalCompletionStatus", "historicalPublicationStatus", "historicalPaymentStatus")
        items.append({**{key: doc[key] for key in (*fields, *historical_fields)}, "shiftCount": len(doc["shifts"]) + doc["historicalRecordCount"], "readyShiftCount": sum(not item["issues"] for item in doc["shifts"]),
            "missingShiftCount": sum(item["amountCents"] is None for item in doc["shifts"]), "staleShiftCount": sum(item["stale"] for item in doc["shifts"]),
            "adjustmentCount": len(doc["adjustments"]), "hasPublished": doc["baseStatementId"] is not None, "pendingStatement": brief})
    summary = {key: total((row[key] for row in items), key) for key in ("latestTotalCents", "publishedTotalCents", "positiveRemainingCents", "negativeRecoveryCents")}
    summary.update({key: total((row[key] for row in items), key) for key in ("historicalCalculatedCents", "historicalRecordCount", "historicalIncompleteCount", "historicalFutureCount")})
    summary.update(paidTotalCents=total((row["paidCents"] for row in items)), pendingCount=sum(row["pendingStatement"] is not None for row in items),
        stalePendingCount=sum(bool(row["pendingStatement"] and row["pendingStatement"]["isStale"]) for row in items), unconfirmedDiffCount=sum(row["hasUnconfirmedDiff"] for row in items))
    return {"role": "manager", "month": month, "summary": summary, "items": items}


def financial_record(row):
    return {"id": row["id"], "amountCents": row["amount_cents"], "targetTotalCents": row["target_total_cents"],
        "version": row["version"], "publishedAt": epoch_iso(row["published_at"]) if row["published_at"] is not None else None,
        "cancelledAt": epoch_iso(row["cancelled_at"]) if row["cancelled_at"] is not None else None}


def record(conn, actor, identifier, action, reason, before, extra=None):
    after = financial_record(statement_row(conn, identifier))
    if extra:
        after.update(extra)
    event(conn, "settlement_events", "statement_id,action,actor_id,reason,before_json,after_json", (identifier, action, actor["id"], reason, dumps(before) if before else None, dumps(after)))


def confirm(conn, actor, body):
    doc = detail(conn, body.employee_id, body.month)
    if not doc["canConfirmOrRefresh"]:
        raise AppError("WAGE_NOT_READY", 409, "工资来源未就绪：" + "；".join(doc["issues"]))
    pending = next((item for item in doc["statements"] if item["id"] == doc["pendingStatementId"]), None)
    if (body.source_hash != doc["sourceHash"] or body.latest_revision != doc["latestRevision"] or
        body.expected_pending_id != doc["pendingStatementId"] or body.expected_pending_version != (pending["version"] if pending else None)):
        raise AppError("VERSION_CONFLICT", 409, "月结来源或待公布工资单版本已变化，请刷新")
    if pending and not pending["isStale"]:
        raise AppError("WAGE_CONFLICT", 409, "已有同依据待公布工资单")
    cancelled = pending["id"] if pending else None
    if pending:
        before = financial_record(statement_row(conn, cancelled))
        conn.execute("UPDATE wage_statements SET cancelled_at=?,version=version+1 WHERE id=?", (m3_common.now_epoch(), cancelled))
        record(conn, actor, cancelled, "refresh_cancel", body.reason, before)
    has_base = doc["baseStatementId"] is not None
    if has_base and doc["proposedDiffCents"] == 0:
        if not cancelled:
            raise AppError("WAGE_NO_DIFFERENCE", 409, "当前工资与最近公布目标相同，无需生成补差")
        return {"outcome": "cancelled_zero_difference", "cancelledStatementId": cancelled, "statement": None, "detail": detail(conn, body.employee_id, body.month)}
    frozen = {key: doc[key] for key in ("employeeId", "employeeName", "month", "shifts", "adjustments", "shiftCommissionCents", "bonusCents", "deductionCents", "netAdjustmentCents", "latestTotalCents", "sourceHash", "historicalItems", "historicalCalculatedCents")}
    # Current editing rights are not part of a wage statement's financial snapshot.
    frozen["adjustments"] = [{k: v for k, v in row.items() if k != "canModify"} for row in doc["adjustments"]]
    safe_amounts(frozen)
    kind = "difference" if has_base else "original"
    identifier = conn.execute("INSERT INTO wage_statements(employee_id,month,revision,kind,base_statement_id,amount_cents,target_total_cents,source_hash,snapshot_json,actor_id,reason,created_at,version) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1)",
        (body.employee_id, body.month, doc["latestRevision"] + 1, kind, doc["baseStatementId"], doc["proposedDiffCents"] if has_base else doc["latestTotalCents"], doc["latestTotalCents"], doc["sourceHash"], dumps(frozen), actor["id"], body.reason, m3_common.now_epoch())).lastrowid
    record(conn, actor, identifier, "confirm", body.reason, None)
    updated = detail(conn, body.employee_id, body.month)
    return {"outcome": ("refreshed_" if cancelled else "created_") + kind, "cancelledStatementId": cancelled,
        "statement": next(item for item in updated["statements"] if item["id"] == identifier), "detail": updated}


def mutate_statement(conn, actor, identifier, body, action, payment_id=None):
    row = statement_row(conn, identifier)
    if row["version"] != body.version:
        raise AppError("VERSION_CONFLICT", 409, "工资单版本已变化，请刷新")
    before = financial_record(row)
    now = m3_common.now_epoch()
    extra = None
    if action in {"publish", "cancel"}:
        if row["published_at"] is not None:
            raise AppError("WAGE_ALREADY_PUBLISHED", 409, "已公布工资单不能修改或撤销")
        if row["cancelled_at"] is not None:
            raise AppError("WAGE_CONFLICT", 409, "工资单已撤销")
        if action == "publish":
            current = source(conn, row["employee_id"], row["month"])
            if pending_is_stale(conn, row, current):
                raise AppError("WAGE_STATEMENT_STALE", 409, "工资单依据已变化或未就绪，请刷新确认")
            conn.execute("UPDATE wage_statements SET published_at=?,version=version+1 WHERE id=?", (now, identifier))
            conn.execute("INSERT INTO wages(id,employee_id,month,amount_cents,details_json) VALUES(?,?,?,?,?)", ("statement_" + str(identifier), row["employee_id"], row["month"], row["amount_cents"], row["snapshot_json"]))
        else:
            conn.execute("UPDATE wage_statements SET cancelled_at=?,version=version+1 WHERE id=?", (now, identifier))
    else:
        if row["published_at"] is None or row["cancelled_at"] is not None or row["amount_cents"] <= 0:
            raise AppError("WAGE_PAYMENT_INVALID", 409, "仅已公布正数工资单可登记或作废发放")
        if action == "payment":
            if body.paid_on > m3_common.today_beijing():
                raise AppError("WAGE_PAYMENT_INVALID", 409, "paidOn不得晚于北京时间今日")
            paid = total((p[0] for p in conn.execute("SELECT amount_cents FROM wage_payments WHERE statement_id=? AND voided_at IS NULL", (identifier,))))
            if paid + body.amount_cents > row["amount_cents"]:
                raise AppError("WAGE_PAYMENT_EXCEEDED", 409, "发放金额超过本单剩余额度")
            payment_id = conn.execute("INSERT INTO wage_payments(statement_id,amount_cents,paid_on,method,actor_id,note,created_at) VALUES(?,?,?,?,?,?,?)", (identifier, body.amount_cents, body.paid_on, body.method, actor["id"], body.note, now)).lastrowid
        else:
            payment = conn.execute("SELECT * FROM wage_payments WHERE id=? AND statement_id=?", (payment_id, identifier)).fetchone()
            if not payment or payment["voided_at"] is not None:
                raise AppError("WAGE_PAYMENT_INVALID", 409, "发放记录不存在、属于其他工资单或已作废")
            conn.execute("UPDATE wage_payments SET voided_at=? WHERE id=?", (now, payment_id))
        conn.execute("UPDATE wage_statements SET version=version+1 WHERE id=?", (identifier,))
        extra = {"paymentId": payment_id}
    record(conn, actor, identifier, action, body.reason, before, extra)
    updated = detail(conn, row["employee_id"], row["month"])
    return {"statement": next(item for item in updated["statements"] if item["id"] == identifier), "detail": updated}
