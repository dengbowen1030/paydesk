"""Per-shop calculation, source identity and append-only payroll revisions."""
from decimal import Decimal
import json

from app.core.errors import AppError
from app.services import business, formulas, m3_common
from app.services.m4_common import check_month, digest, dumps, event, history, manager_business_item, money, person, safe_amounts, shop_name, total
from app.services.schedules import epoch_iso, schedule_item

MODULES = {"refund": "refundCents", "transfer": "transferCents", "usedDeposit": "commissionCents",
           "deposit": "depositCents", "cost": "costCents", "afterSales": "afterSalesCents"}


def snapshot_item(conn, row):
    frozen = json.loads(row["snapshot_json"])
    safe_amounts(frozen)
    money(row["amount_cents"], "冻结工资行")
    if frozen["calculation"]["amountCents"] != row["amount_cents"]:
        raise AppError("PAYROLL_CONFLICT", 409, "冻结快照明细与工资金额不一致，请核验原始记录")
    return safe_amounts({"id": row["id"], "shiftId": row["shift_id"], "shopId": row["shop_id"],
        "shopName": frozen.get("shopName", shop_name(conn, row["shop_id"])), "revision": row["revision"],
        "sourceHash": row["source_hash"], "shopSourceHash": row["shop_source_hash"], "inputVersion": row["input_version"],
        "calculation": frozen["calculation"], "actorName": person(conn, row["actor_id"])["name"],
        "reason": row["reason"], "createdAt": epoch_iso(row["created_at"])})


def parameters(conn, shift, shop, override, latest):
    version = override["version"] if override else 0
    if latest and version == latest["input_version"]:
        frozen = json.loads(latest["snapshot_json"])["calculation"]
        return {"rateBp": frozen["rateBp"], "adCents": frozen["adCents"], "formulaId": frozen["formulaId"],
            "formulaVersion": frozen["formulaVersion"], "formulaName": frozen["formulaName"], "formulaExpr": frozen["formulaExpr"],
            "rateSource": "frozen_snapshot", "adSource": "frozen_snapshot", "formulaSource": "frozen_snapshot", "inputVersion": version}
    if override:
        rate, ad, rate_source, ad_source = override["rate_bp"], override["ad_cents"], "shift_override", "shift_override"
        formula = formulas.get(conn, override["formula_id"])
        formula_source = "shift_override"
    else:
        employee = person(conn, shift["employee_id"])
        defaults = conn.execute("SELECT * FROM payroll_settings WHERE id=1").fetchone()
        settings = conn.execute("SELECT * FROM shop_settings WHERE shop_id=?", (shop,)).fetchone()
        rate, rate_source = None, "unset"
        for source, row in (("employee", employee), ("shop", settings), ("global", defaults)):
            if row and row["rate_bp"] is not None:
                rate, rate_source = row["rate_bp"], source
                break
        ad, ad_source = None, "unset"
        for source, row in (("shop", settings), ("global", defaults)):
            if row and row["ad_" + shift["slot"] + "_cents"] is not None:
                ad, ad_source = row["ad_" + shift["slot"] + "_cents"], source
                break
        formula = formulas.get(conn, formulas.default_id(conn))
        formula_source = "default_formula"
    return {"rateBp": rate, "adCents": ad, "formulaId": formula["id"], "formulaVersion": formula["version"],
        "formulaName": formula["name"], "formulaExpr": formula["expr"], "rateSource": rate_source,
        "adSource": ad_source, "formulaSource": formula_source, "inputVersion": version}


def state(conn, shift, calculate=True):
    """No schedule projection here: weekly schedule displays call this function."""
    shops = json.loads(shift["shop_ids_json"])
    latest = {row["shop_id"]: row for row in conn.execute("SELECT * FROM payroll_shop_snapshots WHERE shift_id=? AND is_latest=1", (shift["id"],))}
    entries = list(conn.execute(
        "SELECT * FROM active_business_entries WHERE type <> 'salaryTransfer' AND target_shift_id=? ORDER BY id",
        (shift["id"],)))
    identity = {"id": shift["id"], "employeeId": shift["employee_id"], "date": shift["date"], "slot": shift["slot"], "shopIds": shops, "status": shift["status"]}
    units, issues = [], []
    if shift["status"] != "active" or not shops:
        issues.append("班次已取消或没有负责店铺")
    if any(entry["shop_id"] not in shops for entry in entries):
        issues.append("存在店铺不属于班次的计薪业务")
    for shop in shops:
        old = latest.get(shop)
        override = conn.execute("SELECT * FROM payroll_shop_inputs WHERE shift_id=? AND shop_id=?", (shift["id"], shop)).fetchone()
        params = parameters(conn, shift, shop, override, old)
        safe_amounts(params)
        review = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (shift["id"], shop)).fetchone()
        proofs = list(conn.execute("SELECT id,phase,version FROM proofs WHERE shift_id=? AND shop_id=? ORDER BY phase,id", (shift["id"], shop)))
        versions = {p["phase"]: p["version"] for p in proofs}
        checked = bool(review and review["status"] == "checked" and json.loads(review["proof_versions_json"]) == versions and set(versions) == {"start", "end"})
        start, end = (review["start_cents"], review["end_cents"]) if review else (None, None)
        own_entries = [entry for entry in entries if entry["shop_id"] == shop]
        problems = []
        if not checked or start is None or end is None:
            problems.append("门店上下班材料尚未完成核对")
        if any(row["checked_status"] != "confirmed" for row in own_entries):
            problems.append("归属本店的分类业务尚未确认")
        if params["rateBp"] is None or params["adCents"] is None:
            problems.append("提成比例或投流费未配置")
        fingerprint = {"shift": identity, "shopId": shop, "startCents": start, "endCents": end,
            "reviewVersion": review["version"] if review else 0, "checked": checked, "proofs": [dict(p) for p in proofs],
            "entries": [{key: row[key] for key in ("id", "source_shift_id", "target_shift_id", "shop_id", "type", "amount_cents", "version", "checked_status")} for row in own_entries],
            "inputs": {key: params[key] for key in ("rateBp", "adCents", "formulaId", "formulaVersion", "formulaExpr", "inputVersion")}}
        safe_amounts(fingerprint)
        shop_hash = digest(fingerprint)
        calc = None
        commute = money(money(end) - money(start), "上下班差额") if start is not None and end is not None else None
        if not problems and calculate:
            from app.services.formula_engine import evaluate_formula
            sums = {module: total((row["amount_cents"] for row in own_entries if MODULES[row["type"]] == module), module) for module in MODULES.values()}
            values = {"commute": Decimal(commute) / 100, "adSpend": Decimal(params["adCents"]) / 100,
                      "rate": Decimal(params["rateBp"]) / 10000, **{name[:-5]: Decimal(value) / 100 for name, value in sums.items()}}
            evaluated = evaluate_formula(params["formulaExpr"], values)
            calc = {"commuteCents": commute, **sums, **{key: params[key] for key in ("rateBp", "adCents", "formulaId", "formulaVersion", "formulaName", "formulaExpr")},
                    "unroundedYuan": evaluated.unrounded_yuan, "amountCents": evaluated.amount_cents, "roundingMode": "ROUND_HALF_UP"}
        units.append({"shopId": shop, "shopName": shop_name(conn, shop), "reviewChecked": checked, "startCents": start, "endCents": end,
            "commuteCents": commute, "reviewVersion": review["version"] if review else 0, "entryRows": own_entries,
            "pendingBusinessCount": sum(row["checked_status"] != "confirmed" for row in own_entries), **params,
            "shopSourceHash": shop_hash, "issues": problems, "previewCalculation": calc,
            "latestSnapshot": snapshot_item(conn, old) if old else None,
            "stale": bool(old and (problems or old["shop_source_hash"] != shop_hash))})
        issues.extend(shop_name(conn, shop) + "：" + problem for problem in problems)
    source_hash = digest({"shift": identity, "shops": [unit["shopSourceHash"] for unit in units]})
    complete = bool(latest) and set(latest) == set(shops)
    revision = max((row["revision"] for row in latest.values()), default=0)
    stale = bool(latest and (issues or not complete or any(unit["stale"] for unit in units) or any(row["source_hash"] != source_hash for row in latest.values())))
    return {"sourceHash": source_hash, "readyForSnapshot": not issues, "hasSnapshot": complete, "stale": stale,
        "latestRevision": revision, "issues": issues, "shops": units,
        "totalPreviewCents": total((unit["previewCalculation"]["amountCents"] for unit in units), "班次试算合计") if calculate and not issues else None,
        "totalSnapshotCents": total((row["amount_cents"] for row in latest.values()), "班次冻结合计") if latest else None}


def detail(conn, actor, shift_id):
    shift = m3_common.get_shift(conn, shift_id)
    doc = state(conn, shift)
    for unit in doc["shops"]:
        unit["attributedEntries"] = [manager_business_item(conn, row) for row in unit.pop("entryRows")]
    revisions = {}
    for row in conn.execute("SELECT * FROM payroll_shop_snapshots WHERE shift_id=? ORDER BY revision DESC,shop_id", (shift_id,)):
        snapshot = snapshot_item(conn, row)
        revision = revisions.setdefault(row["revision"], {"revision": row["revision"], "totalAmountCents": 0,
            "sourceHash": row["source_hash"], "actorName": snapshot["actorName"], "reason": row["reason"], "createdAt": snapshot["createdAt"], "shopSnapshots": []})
        revision["shopSnapshots"].append(snapshot)
        revision["totalAmountCents"] = money(revision["totalAmountCents"] + row["amount_cents"], "历史班次合计")
    events = history(conn, "payroll_events", "e.kind='shop_inputs' AND e.target_id=?", (shift_id,), action=False)
    for item in events:
        item.update(kind="shop_inputs", targetId=shift_id)
    return {"shift": schedule_item(conn, shift, manager=True), **doc, "history": list(revisions.values()), "inputHistory": events}


def save_inputs(conn, actor, shift_id, body):
    shift = m3_common.get_shift(conn, shift_id)
    if shift["status"] != "active":
        raise AppError("PAYROLL_CONFLICT", 409, "班次已取消")
    shops = json.loads(shift["shop_ids_json"])
    before = []
    for item in body.items:
        if item.shop_id not in shops:
            raise AppError("PAYROLL_CONFLICT", 409, "输入店铺不属于班次")
        old = conn.execute("SELECT * FROM payroll_shop_inputs WHERE shift_id=? AND shop_id=?", (shift_id, item.shop_id)).fetchone()
        if item.version != (old["version"] if old else 0):
            raise AppError("PAYROLL_CONFLICT", 409, "逐店输入版本已变化")
        formulas.get(conn, item.formula_id, active=True)
        if old:
            before.append({key: old[key] for key in ("shop_id", "rate_bp", "ad_cents", "formula_id", "version")})
        conn.execute("INSERT INTO payroll_shop_inputs(shift_id,shop_id,rate_bp,ad_cents,formula_id,version,actor_id,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(shift_id,shop_id) DO UPDATE SET rate_bp=excluded.rate_bp,ad_cents=excluded.ad_cents,formula_id=excluded.formula_id,version=excluded.version,actor_id=excluded.actor_id,updated_at=excluded.updated_at",
            (shift_id, item.shop_id, item.rate_bp, money(item.ad_cents), item.formula_id, item.version + 1, actor["id"], m3_common.now_epoch()))
    event(conn, "payroll_events", "kind,target_id,actor_id,reason,before_json,after_json",
          ("shop_inputs", shift_id, actor["id"], body.reason, dumps({"items": before}), dumps({"items": [item.model_dump(mode="json", by_alias=True) for item in body.items]})))
    return detail(conn, actor, shift_id)


def generate(conn, actor, shift_id, body):
    shift = m3_common.get_shift(conn, shift_id)
    if shift["status"] != "active":
        raise AppError("PAYROLL_CONFLICT", 409, "班次已取消，不能生成快照")
    doc = state(conn, shift)
    if not doc["readyForSnapshot"]:
        raise AppError("PAYROLL_NOT_READY", 409, "班次尚未全部核对或参数未配置")
    if (body.source_hash != doc["sourceHash"] or body.latest_revision != doc["latestRevision"] or
        body.shop_input_versions != {unit["shopId"]: unit["inputVersion"] for unit in doc["shops"]}):
        raise AppError("VERSION_CONFLICT", 409, "算薪来源、快照或逐店输入版本已变化")
    if doc["hasSnapshot"] and not doc["stale"]:
        raise AppError("PAYROLL_CONFLICT", 409, "当前依据已生成完整快照，无需重复生成")
    revision = doc["latestRevision"] + 1
    conn.execute("UPDATE payroll_shop_snapshots SET is_latest=0 WHERE shift_id=? AND is_latest=1", (shift_id,))
    for unit in doc["shops"]:
        calc = unit["previewCalculation"]
        fields = ("commuteCents", "refundCents", "transferCents", "commissionCents", "depositCents", "costCents", "afterSalesCents")
        conn.execute("INSERT INTO payroll_shop_snapshots(shift_id,shop_id,employee_id,date,slot,revision,source_hash,shop_source_hash,input_version,rate_bp,ad_cents,formula_id,formula_version,formula_expr_snapshot,commute_cents,refund_cents,transfer_cents,commission_cents,deposit_cents,cost_cents,after_sales_cents,unrounded_yuan,amount_cents,snapshot_json,actor_id,reason,created_at) VALUES(" + ",".join("?" for _ in range(27)) + ")",
            (shift_id, unit["shopId"], shift["employee_id"], shift["date"], shift["slot"], revision, doc["sourceHash"], unit["shopSourceHash"], unit["inputVersion"], calc["rateBp"], calc["adCents"], calc["formulaId"], calc["formulaVersion"], calc["formulaExpr"], *(calc[field] for field in fields), calc["unroundedYuan"], calc["amountCents"], dumps({"shopName": unit["shopName"], "calculation": calc}), actor["id"], body.reason, m3_common.now_epoch()))
    return detail(conn, actor, shift_id)


def wage_displays(conn, items):
    for item in items:
        if not conn.execute("SELECT 1 FROM payroll_shop_snapshots WHERE shift_id=? AND is_latest=1", (item["id"],)).fetchone():
            continue
        shift = m3_common.get_shift(conn, item["id"])
        doc = state(conn, shift, calculate=False)
        booking = conn.execute("SELECT shop_id FROM payroll_booking WHERE shift_id=?", (item["id"],)).fetchone()
        shop = booking[0] if booking and booking[0] in item["shopIds"] else item["shopIds"][0] if item["shopIds"] else doc["shops"][0]["shopId"] if doc["shops"] else conn.execute("SELECT shop_id FROM payroll_shop_snapshots WHERE shift_id=? LIMIT 1", (item["id"],)).fetchone()[0]
        item["wageDisplay"] = {"bookingShopId": shop, "amountCents": doc["totalSnapshotCents"], "stale": doc["stale"]}


def overview(conn, actor, date=None, shop_id=None):
    date = date or m3_common.today_beijing()
    items = []
    for row in conn.execute("SELECT * FROM schedules WHERE date=? AND status='active' ORDER BY slot,employee_id,id", (date,)):
        if shop_id and shop_id not in json.loads(row["shop_ids_json"]):
            continue
        doc = state(conn, row)
        items.append({"shift": schedule_item(conn, row, manager=True), **{key: doc[key] for key in ("readyForSnapshot", "hasSnapshot", "stale", "latestRevision", "issues", "totalPreviewCents", "totalSnapshotCents")},
            "shopAmounts": {unit["shopId"]: unit["previewCalculation"]["amountCents"] if unit["previewCalculation"] else None for unit in doc["shops"]}})
    return {"date": date, "todayBeijing": m3_common.today_beijing(), "draftTotalCents": total((item["totalPreviewCents"] for item in items if item["totalPreviewCents"] is not None)),
        "readyCount": sum(item["readyForSnapshot"] for item in items), "missingCount": sum(not item["hasSnapshot"] for item in items), "staleCount": sum(item["stale"] for item in items), "items": items}


def monthly(conn, month=None, shop_id=None):
    month = check_month(month or m3_common.today_beijing()[:7])
    rows = {}
    def employee(identifier):
        user = person(conn, identifier)
        return rows.setdefault(identifier, {"employeeId": identifier, "employeeName": user["name"], "employeeStatus": user["status"],
            "shiftCount": 0, "snapshotCount": 0, "missingCount": 0, "staleCount": 0, "shiftCommissionCents": 0, "bonusCents": 0, "deductionCents": 0})
    for shift in conn.execute("SELECT * FROM schedules WHERE substr(date,1,7)=? AND status='active' ORDER BY id", (month,)):
        if shop_id and shop_id not in json.loads(shift["shop_ids_json"]):
            continue
        doc = state(conn, shift)
        row = employee(shift["employee_id"])
        for key, value in (("shiftCount", 1), ("snapshotCount", int(doc["hasSnapshot"])), ("missingCount", int(not doc["hasSnapshot"])), ("staleCount", int(doc["stale"]))):
            row[key] += value
        amounts = [unit["previewCalculation"]["amountCents"] for unit in doc["shops"] if unit["previewCalculation"] and (not shop_id or unit["shopId"] == shop_id)]
        row["shiftCommissionCents"] = total([row["shiftCommissionCents"], *amounts])
    for adjustment in conn.execute("SELECT * FROM wage_adjustments WHERE month=? AND voided=0 ORDER BY id", (month,)):
        if shop_id and adjustment["shop_id"] != shop_id:
            continue
        row = employee(adjustment["employee_id"])
        key = "bonusCents" if adjustment["nature"] == "bonus" else "deductionCents"
        row[key] = money(row[key] + money(adjustment["amount_cents"]))
    for row in rows.values():
        row["netAdjustmentCents"] = money(row["bonusCents"] - row["deductionCents"])
        row["totalWageCents"] = total([row["shiftCommissionCents"], row["netAdjustmentCents"]])
    return {"month": month, "shopId": shop_id, "items": list(rows.values()),
        **{("total" + key[0].upper() + key[1:] if not key.startswith("total") else key): total((row[key] for row in rows.values())) for key in ("shiftCommissionCents", "bonusCents", "deductionCents", "totalWageCents")},
        "missingCount": sum(row["missingCount"] for row in rows.values()), "staleCount": sum(row["staleCount"] for row in rows.values())}
