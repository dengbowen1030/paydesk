"""Exact finance projections and mutations; the API owns the single write transaction."""
from calendar import monthrange
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
import json
from uuid import uuid4

from app.core.errors import AppError
from app.services import m3_common, payroll
from app.services.m4_common import check_month, dumps, event, history, money, shop_name, total
from app.services.schedules import epoch_iso

AMOUNTS = {
    "revenueCents": "revenue", "transferCents": "transfer", "refundCents": "refund",
    "costCents": "cost", "adSpendCents": "adSpend", "shareCents": "referenceShare",
}
SOURCE_AMOUNTS = {
    "revenueCents": "liushui", "transferCents": "transfer", "refundCents": "refund",
    "costCents": "cost", "adSpendCents": "adSpend", "shareCents": "fencheng",
}
TOTAL_FIELDS = (
    "revenueCents", "transferCents", "refundCents", "costCents", "adSpendCents",
    "wagesCents", "otherExpenseCents", "otherIncomeCents", "monthFeeCents",
)


def require_shop(conn, identifier, *, active=False):
    row = conn.execute("SELECT * FROM shops WHERE id=?", (identifier,)).fetchone()
    if not row:
        raise AppError("NOT_FOUND", 404, "店铺不存在")
    if active and row["status"] != "active":
        raise AppError("FINANCE_CONFLICT", 409, "停用店铺不能新增经营记录")
    return row


def selected_shops(conn, shop_id=None):
    if shop_id:
        return [require_shop(conn, shop_id)]
    return list(conn.execute("SELECT * FROM shops ORDER BY created_at,id"))


def dates_between(start, end):
    start_date, end_date = date.fromisoformat(start), date.fromisoformat(end)
    if end_date < start_date or (end_date - start_date).days > 366:
        raise AppError("VALIDATION_ERROR", 422, "日期范围须正序且不超过367天")
    return [(start_date + timedelta(days=i)).isoformat() for i in range((end_date - start_date).days + 1)]


def valid_past_day(day):
    if day > m3_common.today_beijing():
        raise AppError("VALIDATION_ERROR", 422, "实际经营记录不能录入未来日期")


def references(conn, shop_id, day, *, kinds=("refund", "transfer", "cost")):
    # Match the handover's attributed shift day, including overnight shifts.
    result = {kind: 0 for kind in kinds}
    placeholders = ",".join("?" for _ in kinds)
    for row in conn.execute(
        "SELECT b.type,b.amount_cents FROM active_business_entries b JOIN schedules s ON s.id=b.target_shift_id "
        "WHERE b.shop_id=? AND s.date=? AND s.status='active' AND b.checked_status='confirmed' "
        f"AND b.type IN ({placeholders}) ORDER BY b.id",
        (shop_id, day, *kinds),
    ):
        result[row["type"]] = money(result[row["type"]] + money(row["amount_cents"]))
    return result


def daily_row(conn, identifier):
    row = conn.execute("SELECT * FROM finance_daily WHERE id=?", (identifier,)).fetchone()
    if not row:
        raise AppError("NOT_FOUND", 404, "日流水不存在")
    return row


def daily_item(conn, row, with_history=True):
    stored = json.loads(row["amounts_json"])
    amounts = {public: money(stored.get(key, 0)) for public, key in AMOUNTS.items()}
    ref = references(conn, row["shop_id"], row["date"])
    linked = not row["is_historical"] and not row["source_record_id"] and bool(conn.execute(
        "SELECT 1 FROM linked_ledgers WHERE daily_id=?", (row["id"],)).fetchone())
    if linked:
        amounts.update({key + "Cents": value for key, value in ref.items()})
    actual = total([amounts["revenueCents"], amounts["transferCents"], -amounts["refundCents"]])
    gross = money(actual - amounts["costCents"])
    result = {
        "id": str(row["id"]), "shopId": row["shop_id"], "shopName": shop_name(conn, row["shop_id"]),
        "date": row["date"], **amounts, "refundManual": bool(row["refund_manual"]),
        "transferManual": bool(row["transfer_manual"]), "referenceRefundCents": ref["refund"],
        "referenceTransferCents": ref["transfer"], "referenceCostCents": ref["cost"], "linkedBusiness": linked,
        "actualRevenueCents": actual, "grossProfitCents": gross,
        "ledgerProfitCents": money(gross - amounts["adSpendCents"]), "note": row["note"],
        "version": row["version"], "voided": bool(row["voided"]), "isHistorical": bool(row["is_historical"]),
        "legacyLocked": bool(row["legacy_locked"]), "sourceRecordId": row["source_record_id"],
        "updatedAt": epoch_iso(row["updated_at"]),
    }
    result["history"] = history(conn, "finance_events", "e.daily_id=?", (row["id"],)) if with_history else []
    return result


def daily_listing(conn, date_from, date_to, shop_id=None, include_voided=False):
    days = dates_between(date_from, date_to)
    shops = selected_shops(conn, shop_id)
    rows = list(conn.execute("SELECT * FROM finance_daily WHERE date>=? AND date<=? ORDER BY date DESC,shop_id", (date_from, date_to)))
    if shop_id:
        rows = [r for r in rows if r["shop_id"] == shop_id]
    indexed = {(r["shop_id"], r["date"]): r for r in rows}
    pending_sources = defaultdict(dict)
    for source in conn.execute("""
            SELECT b.shop_id,s.date,b.type,b.amount_cents FROM active_business_entries b
            JOIN schedules s ON b.target_shift_id=s.id
            WHERE s.date BETWEEN ? AND ? AND s.status='active' AND b.checked_status='confirmed'
            AND b.type IN ('refund','transfer','cost') AND (? IS NULL OR b.shop_id=?)""",
            (date_from,date_to,shop_id,shop_id)):
        group = pending_sources[(source["shop_id"],source["date"])]
        field = "reference" + source["type"].title() + "Cents"
        group[field] = money(group.get(field, 0) + source["amount_cents"])
    missing = [
        {"shopId": shop["id"], "shopName": shop["name"], "date": day, **pending_sources.get((shop["id"], day), {}),
         "state": "voided" if indexed.get((shop["id"], day)) else "not_recorded"}
        for shop in shops for day in days
        if (shop["id"], day) not in indexed or indexed[(shop["id"], day)]["voided"]
    ]
    return {"items": [daily_item(conn, r) for r in rows if include_voided or not r["voided"]],
            "missingDays": missing,
            "warnings": [{"code": "MISSING_LEDGER", "message": "部分店铺日期未录入流水，不能作为零收入", "count": len(missing)}] if missing else []}


def legacy_source(conn, row):
    record = conn.execute("SELECT * FROM m5_legacy_records WHERE id=?", (row["source_record_id"],)).fetchone()
    if not record:
        raise AppError("IMPORT_CONFLICT", 409, "历史来源关联缺失，不能直接覆盖")
    return json.loads(record["source_json"])


def yuan_for_legacy(value):
    # Do not silently drop a cent when returning safe integer cents to old Number input.
    decimal = Decimal(money(value)) / 100
    number = float(decimal)
    if Decimal(str(number)) != decimal:
        raise AppError("VALIDATION_ERROR", 422, "金额无法无损转换到历史元输入，请使用可精确表示的金额")
    return int(decimal) if decimal == decimal.to_integral_value() else number


def revise_source(conn, actor, row, source, reason, *, voided=None, shop_id=None):
    if not row["source_record_id"]:
        if row["legacy_locked"]:
            raise AppError("LEGACY_LOCKED", 409, "历史记录缺少来源版本关联，须先迁移核验")
        return
    from app.services.legacy_import import revise_finance_record
    revise_finance_record(conn, actor, row["source_record_id"], source=source, reason=reason,
                          voided=voided, shop_id=shop_id, expected_version=row["version"])


def save_daily(conn, actor, body, identifier=None, action="save"):
    old = daily_row(conn, identifier) if identifier else None
    if old and old["version"] != body.version:
        raise AppError("VERSION_CONFLICT", 409, "日流水版本已变化，请刷新")
    before = daily_item(conn, old, False) if old else None
    now = m3_common.now_epoch()
    if action in {"void", "restore"}:
        desired = int(action == "void")
        if bool(old["voided"]) == bool(desired):
            raise AppError("FINANCE_CONFLICT", 409, "流水已处于该状态")
        if old["source_record_id"] or old["legacy_locked"]:
            revise_source(conn, actor, old, legacy_source(conn, old), body.reason, voided=bool(desired))
        conn.execute("UPDATE finance_daily SET voided=?,version=version+1,updated_at=? WHERE id=?", (desired, now, identifier))
    else:
        valid_past_day(body.date)
        require_shop(conn, body.shop_id, active=old is None or old["shop_id"] != body.shop_id)
        if old and old["voided"]:
            raise AppError("FINANCE_CONFLICT", 409, "先恢复已作废流水，再编辑内容")
        occupied = conn.execute("SELECT id FROM finance_daily WHERE shop_id=? AND date=?", (body.shop_id, body.date)).fetchone()
        if occupied and (not old or occupied[0] != old["id"]):
            raise AppError("FINANCE_CONFLICT", 409, "同店同日已有流水（包括已作废记录），请编辑或恢复原记录")
        public = body.model_dump(mode="json", by_alias=True)
        amounts = {stored: money(public[key]) for key, stored in AMOUNTS.items()}
        linked = body.linked_business
        if linked is None:
            linked = bool(before and before["linkedBusiness"])
        if linked:
            if old and (old["source_record_id"] or old["is_historical"] or old["legacy_locked"]):
                raise AppError("LEGACY_LOCKED", 409, "历史账目请按原始来源修订")
            amounts.update(references(conn, body.shop_id, body.date))
        if old:
            previous_amounts = json.loads(old["amounts_json"])
            for legacy_key in ("otherIncome", "otherExpense"):
                if legacy_key in previous_amounts:
                    amounts[legacy_key] = money(previous_amounts[legacy_key])
        if old and (old["source_record_id"] or old["legacy_locked"]):
            source = legacy_source(conn, old)
            source.update({key: yuan_for_legacy(public[name]) for name, key in SOURCE_AMOUNTS.items()})
            source.update(date=body.date, note=body.note, refundManual=body.refund_manual, transferManual=body.transfer_manual)
            revise_source(conn, actor, old, source, body.reason, shop_id=body.shop_id)
        values = (body.shop_id, body.date, dumps(amounts), body.note, int(body.refund_manual and not linked),
                  int(body.transfer_manual and not linked), now)
        if old:
            conn.execute("UPDATE finance_daily SET shop_id=?,date=?,amounts_json=?,note=?,refund_manual=?,transfer_manual=?,updated_at=?,version=version+1 WHERE id=?", (*values, identifier))
        else:
            identifier = conn.execute("INSERT INTO finance_daily(shop_id,date,amounts_json,note,refund_manual,transfer_manual,updated_at) VALUES(?,?,?,?,?,?,?)", values).lastrowid
        if linked:
            conn.execute("INSERT OR IGNORE INTO linked_ledgers(daily_id) VALUES (?)", (identifier,))
        else:
            conn.execute("DELETE FROM linked_ledgers WHERE daily_id=?", (identifier,))
    after = daily_item(conn, daily_row(conn, identifier), False)
    event(conn, "finance_events", "daily_id,actor_id,action,reason,before_json,after_json",
          (identifier, actor["id"], action if action != "save" else "update" if old else "create", body.reason, dumps(before) if before else None, dumps(after)))
    return {"ledger": daily_item(conn, daily_row(conn, identifier))}, before, str(identifier)


def expense_row(conn, identifier):
    row = conn.execute("SELECT * FROM expenses WHERE id=?", (identifier,)).fetchone()
    if not row:
        raise AppError("NOT_FOUND", 404, "其他收支不存在")
    return row


def expense_item(conn, row, with_history=True):
    return {"id": row["id"], "shopId": row["shop_id"], "shopName": shop_name(conn, row["shop_id"]),
            "date": row["date"], "nature": row["nature"], "type": row["type"], "amountCents": money(row["amount_cents"]),
            "note": row["note"], "version": row["version"], "voided": bool(row["voided"]),
            "isHistorical": bool(row["is_historical"]), "legacyLocked": bool(row["legacy_locked"]),
            "sourceRecordId": row["source_record_id"], "updatedAt": epoch_iso(row["updated_at"]),
            "history": history(conn, "expense_events", "e.expense_id=?", (row["id"],)) if with_history else []}


def expenses_listing(conn, month=None, shop_id=None, include_voided=False):
    clauses, params = [], []
    if month:
        check_month(month)
        clauses.append("substr(date,1,7)=?")
        params.append(month)
    if shop_id:
        require_shop(conn, shop_id)
        clauses.append("shop_id=?")
        params.append(shop_id)
    if not include_voided:
        clauses.append("voided=0")
    rows = list(conn.execute("SELECT * FROM expenses WHERE " + (" AND ".join(clauses) or "1=1") + " ORDER BY date DESC,id", params))
    return {"items": [expense_item(conn, row) for row in rows],
            "incomeCents": total(row["amount_cents"] for row in rows if row["nature"] == "income" and not row["voided"]),
            "expenseCents": total(row["amount_cents"] for row in rows if row["nature"] == "expense" and not row["voided"])}


def save_expense(conn, actor, body, identifier=None, void=False):
    old = expense_row(conn, identifier) if identifier else None
    if old and old["version"] != body.version:
        raise AppError("VERSION_CONFLICT", 409, "其他收支版本已变化，请刷新")
    if old and old["voided"]:
        raise AppError("FINANCE_CONFLICT", 409, "已作废收支不可再次修改")
    before = expense_item(conn, old, False) if old else None
    now = m3_common.now_epoch()
    if void:
        if old["source_record_id"] or old["legacy_locked"]:
            revise_source(conn, actor, old, legacy_source(conn, old), body.reason, voided=True)
        conn.execute("UPDATE expenses SET voided=1,version=version+1,actor_id=?,updated_at=? WHERE id=?", (actor["id"], now, identifier))
    else:
        valid_past_day(body.date)
        require_shop(conn, body.shop_id, active=old is None or old["shop_id"] != body.shop_id)
        if old and (old["source_record_id"] or old["legacy_locked"]):
            source = legacy_source(conn, old)
            source.update(date=body.date, nature=body.nature, type=body.type, amount=yuan_for_legacy(body.amount_cents), note=body.note)
            revise_source(conn, actor, old, source, body.reason, shop_id=body.shop_id)
        values = (body.shop_id, body.date, body.nature, body.type, money(body.amount_cents), body.note, actor["id"], now)
        if old:
            conn.execute("UPDATE expenses SET shop_id=?,date=?,nature=?,type=?,amount_cents=?,note=?,actor_id=?,updated_at=?,version=version+1 WHERE id=?", (*values, identifier))
        else:
            identifier = "expense_" + uuid4().hex
            conn.execute("INSERT INTO expenses(shop_id,date,nature,type,amount_cents,note,actor_id,updated_at,id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)", (*values, identifier, now))
    after = expense_item(conn, expense_row(conn, identifier), False)
    event(conn, "expense_events", "expense_id,action,actor_id,reason,before_json,after_json",
          (identifier, "void" if void else "update" if old else "create", actor["id"], body.reason, dumps(before) if before else None, dumps(after)))
    return {"expense": expense_item(conn, expense_row(conn, identifier))}, before, identifier


def month_fee_item(conn, shop, month, row=None):
    if row is None:
        row = conn.execute("SELECT * FROM finance_month_fees WHERE shop_id=? AND month=?", (shop["id"], month)).fetchone()
    return {"shopId": shop["id"], "shopName": shop["name"], "month": month,
            "amountCents": money(row["amount_cents"]) if row else 0, "version": row["version"] if row else 0,
            "isHistorical": bool(row and row["is_historical"]), "legacyLocked": bool(row and row["legacy_locked"])}


def month_fees(conn, month, shop_id=None):
    check_month(month)
    items = [month_fee_item(conn, shop, month) for shop in selected_shops(conn, shop_id)]
    return {"items": items, "totalCents": total(item["amountCents"] for item in items)}


def save_month_fee(conn, actor, shop_id, month, body):
    check_month(month)
    if month > m3_common.today_beijing()[:7]:
        raise AppError("VALIDATION_ERROR", 422, "不能录入未来月份的实际抽成")
    old = conn.execute("SELECT * FROM finance_month_fees WHERE shop_id=? AND month=?", (shop_id, month)).fetchone()
    shop = require_shop(conn, shop_id, active=old is None)
    if body.version != (old["version"] if old else 0):
        raise AppError("VERSION_CONFLICT", 409, "月度抽成版本已变化，请刷新")
    before = month_fee_item(conn, shop, month, old) if old else None
    if old and (old["source_record_id"] or old["legacy_locked"]):
        source = legacy_source(conn, old)
        source.update(month=month, amount=yuan_for_legacy(body.amount_cents))
        revise_source(conn, actor, old, source, body.reason, shop_id=shop_id)
    now = m3_common.now_epoch()
    if old:
        identifier = old["id"]
        conn.execute("UPDATE finance_month_fees SET amount_cents=?,version=version+1,updated_at=? WHERE id=?", (money(body.amount_cents), now, identifier))
    else:
        identifier = conn.execute("INSERT INTO finance_month_fees(shop_id,month,amount_cents,version,updated_at) VALUES(?,?,?,1,?)", (shop_id, month, money(body.amount_cents), now)).lastrowid
    event(conn, "finance_fee_events", "fee_id,actor_id,reason,before_cents,after_cents", (identifier, actor["id"], body.reason, old["amount_cents"] if old else None, money(body.amount_cents)))
    return {"fee": month_fee_item(conn, shop, month)}, before, f"{shop_id}/{month}"


def empty_totals():
    return {**{key: 0 for key in TOTAL_FIELDS}, "recordedDays": 0, "missingDays": 0,
            "actualRevenueCents": 0, "grossProfitCents": 0, "ledgerProfitCents": 0,
            "netProfitCents": None, "legacyCalculatedNetCents": None}


def finish_totals(values, *, incomplete=False):
    values["actualRevenueCents"] = total([values["revenueCents"], values["transferCents"], -values["refundCents"]])
    values["grossProfitCents"] = money(values["actualRevenueCents"] - values["costCents"])
    values["ledgerProfitCents"] = money(values["grossProfitCents"] - values["adSpendCents"])
    net = total([values["ledgerProfitCents"], -values["wagesCents"], -values["otherExpenseCents"], values["otherIncomeCents"], -values["monthFeeCents"]])
    values["netProfitCents"] = None if incomplete or values["missingDays"] else net
    return values


def profit_report(conn, year, month=None, shop_id=None):
    if month:
        check_month(month)
        if int(month[:4]) != year:
            raise AppError("VALIDATION_ERROR", 422, "year与month必须属于同一年")
        start, end = month + "-01", month + f"-{monthrange(year, int(month[5:]))[1]:02d}"
    else:
        start, end = f"{year:04d}-01-01", f"{year:04d}-12-31"
    days = dates_between(start, end)
    today = m3_common.today_beijing()
    shops = selected_shops(conn, shop_id)
    ids = {shop["id"] for shop in shops}
    by_day = {(shop["id"], day): empty_totals() for shop in shops for day in days}
    # Use the same per-shop frozen amounts as the profit calculation. A shift
    # shared by two shops counts once when displaying the all-shops headcount.
    staff, shifts = {}, {}
    shop_names = {shop["id"]: shop["name"] for shop in shops}
    handoff = defaultdict(int)
    names = {r["id"]: r["name"] for r in conn.execute("SELECT id,name FROM users")}

    def bucket(rows, key):
        return rows.setdefault(key, {"key": key, "label": names.get(key, key), "shopNames": [], "adCents": None,
            "shifts": 0, "pending": 0, "commissionCents": 0, "bonusCents": 0, "deductionCents": 0})

    def breakdown(rows):
        for item in rows.values():
            item["totalCents"] = None if item["pending"] else total([
                item["commissionCents"], item["bonusCents"], -item["deductionCents"]])
        return list(rows.values())
    invalid = set()
    warnings = []
    for row in conn.execute("SELECT * FROM finance_daily WHERE date>=? AND date<=? AND voided=0 ORDER BY date,id", (start, end)):
        if row["shop_id"] not in ids:
            continue
        item = daily_item(conn, row, False)
        values = by_day[(row["shop_id"], row["date"])]
        for key in ("revenueCents", "transferCents", "refundCents", "costCents", "adSpendCents"):
            values[key] = item[key]
        stored = json.loads(row["amounts_json"])
        # Preserve older portal in-row other income/expense until its explicit migration.
        values["otherIncomeCents"] = money(stored.get("otherIncome", 0))
        values["otherExpenseCents"] = money(stored.get("otherExpense", 0))
        values["recordedDays"] = 1
    for (sid, day), values in by_day.items():
        if day <= today and not values["recordedDays"]:
            values["missingDays"] = 1
        elif day > today:
            invalid.add((sid, day))
    for shift in conn.execute("SELECT * FROM schedules WHERE date>=? AND date<=? AND status='active' ORDER BY date,id", (start, end)):
        if shift["date"] > today:
            continue
        if not ids.intersection(json.loads(shift["shop_ids_json"])):
            continue
        state = payroll.state(conn, shift, calculate=False)
        counted, pending = False, False
        targets = (bucket(staff, shift["employee_id"]), bucket(shifts, shift["slot"]))
        for unit in state["shops"]:
            if unit["shopId"] not in ids:
                continue
            for target in targets:
                if unit["shopName"] not in target["shopNames"]:
                    target["shopNames"].append(unit["shopName"])
            values = by_day[(unit["shopId"], shift["date"])]
            overlap = conn.execute("SELECT 1 FROM m5_legacy_records WHERE kind='shifts' AND voided=0 AND employee_id=? AND shop_id=? AND date=? AND slot=? LIMIT 1",
                                   (shift["employee_id"], unit["shopId"], shift["date"], shift["slot"])).fetchone()
            if overlap:
                pending = True
                invalid.add((unit["shopId"], shift["date"]))
                warnings.append({"code": "HISTORICAL_LIVE_CONFLICT", "message": "新旧班次重叠，暂保留历史计算金额且不重复扣薪，净利润待处理", "shopId": unit["shopId"], "date": shift["date"], "count": 1})
                continue
            counted = True
            if unit["latestSnapshot"]:
                calculation = unit["latestSnapshot"]["calculation"]
                values["wagesCents"] = money(values["wagesCents"] + calculation["amountCents"])
                if not (unit["issues"] or unit["stale"]):
                    for target in targets:
                        target["commissionCents"] = money(target["commissionCents"] + calculation["amountCents"])
                        target["adCents"] = money((target["adCents"] or 0) + calculation["adCents"])
                    for field in ("commuteCents", *payroll.MODULES.values()):
                        handoff[field] = money(handoff[field] + calculation[field])
            if unit["issues"] or unit["stale"] or not unit["latestSnapshot"]:
                pending = True
                invalid.add((unit["shopId"], shift["date"]))
                warnings.append({"code": "WAGE_NOT_READY", "message": "工资草稿未核对、缺少冻结快照或已失效", "shopId": unit["shopId"], "date": shift["date"], "count": 1})
        for target in targets:
            target["shifts"] += int(counted)
            target["pending"] += int(pending)
    if conn.execute("SELECT 1 FROM m5_legacy_records WHERE kind='shifts' AND voided=0 LIMIT 1").fetchone():
        from app.services.legacy_import import historical_wages_by_shop
        historical = historical_wages_by_shop(conn, start, min(end, today), list(ids))
        for sid, item in historical.items():
            for day, amount in item["days"].items():
                if (sid, day) in by_day:
                    by_day[(sid, day)]["wagesCents"] = money(by_day[(sid, day)]["wagesCents"] + amount)
            if item["incompleteCount"] or item["futureCount"]:
                invalid.update((sid, day) for day in item["days"] if (sid, day) in by_day)
                warnings.append({"code": "HISTORICAL_INPUT_INCOMPLETE", "message": "历史班次含空白或未来输入，计算金额不代表完成或已发工资", "shopId": sid, "count": item["incompleteCount"] + item["futureCount"]})
            if item["recordCount"]:
                warnings.append({"code": "HISTORICAL_PAYMENT_UNKNOWN", "message": "历史工资为备份计算结果，公布及付款状态未知", "shopId": sid, "count": item["recordCount"]})
    for row in conn.execute("SELECT * FROM wage_adjustments WHERE date>=? AND date<=? AND voided=0 ORDER BY date,id", (start, end)):
        key = (row["shop_id"], row["date"])
        if key in by_day:
            if row["date"] <= today:
                target = bucket(staff, row["employee_id"])
                if shop_names[row["shop_id"]] not in target["shopNames"]:
                    target["shopNames"].append(shop_names[row["shop_id"]])
                field = "bonusCents" if row["nature"] == "bonus" else "deductionCents"
                target[field] = money(target[field] + row["amount_cents"])
            by_day[key]["wagesCents"] = money(by_day[key]["wagesCents"] + money(row["amount_cents"]) * (1 if row["nature"] == "bonus" else -1))
    for row in conn.execute("SELECT * FROM expenses WHERE date>=? AND date<=? AND voided=0 ORDER BY date,id", (start, end)):
        key = (row["shop_id"], row["date"])
        if key in by_day:
            field = "otherIncomeCents" if row["nature"] == "income" else "otherExpenseCents"
            by_day[key][field] = money(by_day[key][field] + money(row["amount_cents"]))
    for row in conn.execute("SELECT * FROM finance_month_fees WHERE month>=? AND month<=? ORDER BY month,id", (start[:7], end[:7])):
        # Assign the month-level fee once to the first day for additive daily graphs.
        key = (row["shop_id"], row["month"] + "-01")
        if key in by_day:
            by_day[key]["monthFeeCents"] = money(row["amount_cents"])

    def aggregate(keys):
        keys = [key for key in keys if key[1] <= today]
        result = empty_totals()
        for key in keys:
            source = by_day[key]
            for field in TOTAL_FIELDS:
                result[field] = money(result[field] + source[field])
            result["recordedDays"] += source["recordedDays"]
            result["missingDays"] += source["missingDays"]
        return finish_totals(result, incomplete=bool(set(keys) & invalid) or not keys)

    period_names = days if month else [f"{year:04d}-{i:02d}" for i in range(1, 13)]
    periods = []
    for period in period_names:
        keys = [key for key in by_day if key[1].startswith(period)]
        periods.append({"period": period, **aggregate(keys)})
    shop_totals = [{"period": month or str(year), "shopId": shop["id"], "shopName": shop["name"],
                    **aggregate([key for key in by_day if key[0] == shop["id"]])} for shop in shops]
    totals = aggregate(list(by_day))
    if end > today:
        warnings.append({"code": "FUTURE_PERIOD", "message": f"经营汇总截至北京时间{today}，未来日期未纳入；旧账对账值仍保留原备份完整范围", "count": sum(day > today for day in days)})
    if totals["missingDays"]:
        warnings.insert(0, {"code": "MISSING_LEDGER", "message": "缺少经营流水，净利润暂不完整；未录入不等于零收入", "count": totals["missingDays"]})
    # Historical comparison never masquerades as complete operational profit.
    if conn.execute("SELECT 1 FROM m5_legacy_records WHERE voided=0 LIMIT 1").fetchone():
        from app.services.legacy_import import historical_profit_by_shop
        months = [month] if month else [f"{year:04d}-{i:02d}" for i in range(1, 13)]
        legacy_totals = defaultdict(int)
        for selected_month in months:
            comparison = historical_profit_by_shop(conn, selected_month, list(ids))
            for sid, item in comparison.items():
                if item["recordCount"]:
                    legacy_totals[sid] = money(legacy_totals[sid] + item["legacyCalculatedNetCents"])
            if not month:
                values = [item["legacyCalculatedNetCents"] for item in comparison.values() if item["recordCount"]]
                if values:
                    next(p for p in periods if p["period"] == selected_month)["legacyCalculatedNetCents"] = total(values)
        for item in shop_totals:
            if item["shopId"] in legacy_totals:
                item["legacyCalculatedNetCents"] = legacy_totals[item["shopId"]]
        if legacy_totals:
            totals["legacyCalculatedNetCents"] = total(legacy_totals.values())
    return {"year": year, "month": month, "shopId": shop_id, "totals": totals,
            "handoff": dict(handoff) or None,
            "employees": breakdown(staff), "shifts": breakdown(shifts),
            "periods": periods, "shops": shop_totals, "warnings": warnings}
