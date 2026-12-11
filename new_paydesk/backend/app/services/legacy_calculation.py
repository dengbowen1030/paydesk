"""Old v1-v6 normalization and ordered JS arithmetic; no database writes."""
from collections import defaultdict
from copy import deepcopy
from datetime import date
from decimal import Decimal
import hashlib
import json
import math

from app.core.errors import AppError
from app.services.formula_engine import compile_formula, evaluate_legacy_formula, _round
from app.services.m4_common import money

SUM_KEYS = ("refund", "transfer", "commission", "deposit", "cost", "afterSales")
SLOT_NAMES = {"morning": "早班", "afternoon": "下午班", "evening": "晚班", "overnight": "凌晨班"}
SLOTS = {value: key for key, value in SLOT_NAMES.items()} | {key: key for key in SLOT_NAMES}
DEFAULT_EXPR = "ROUND((上下班 - 退款 + 转账 + 佣金 - 存款 - 成本 - 售后) * 提成比例 - 投流费, 2)"
KINDS = ("shifts", "daily", "adjustments", "expenses", "monthFees")


def fail(message):
    raise AppError("VALIDATION_ERROR", 422, message)


def number(value):
    if value is None or value == "": return 0.0
    if isinstance(value, bool) or not isinstance(value, (str, int, float, Decimal)): fail("旧账金额格式无效")
    try: result = float(value)
    except (ValueError, OverflowError): fail("旧账金额格式无效")
    if not math.isfinite(result) or abs(result) > 90071992547409.91: fail("旧账金额超出安全范围")
    return result


def round2(value):
    return float(_round(Decimal(str(value)), 2, "LEGACY_JS_ROUND"))


def cents(value):
    return money(int(_round(Decimal(str(number(value))), 2, "LEGACY_JS_ROUND") * 100))


def yuan(value):
    decimal = Decimal(money(value)) / 100
    converted = float(decimal)
    if Decimal(str(converted)) != decimal:
        fail("金额无法无损转换到历史元输入，请使用可精确表示的金额")
    return converted


def ordered_sum(values, *, rounded=False):
    value = 0.0
    for item in values:
        value += number(item)
        if rounded: value = round2(value)
    return value


def array(value):
    return [number(item) for item in value] if isinstance(value, list) else [number(value)]


def module_values(row):
    modules = row.get("modules") or {}
    commute = modules.get("commute") or {}
    values = {key: round2(ordered_sum(modules.get(key, []))) for key in SUM_KEYS}
    values["commute"] = round2(round2(ordered_sum(array(commute.get("end")))) - round2(ordered_sum(array(commute.get("start")))))
    return values


def input_state(row):
    modules = row.get("modules") or {}
    start = modules.get("commute", {}).get("start", [])
    end = modules.get("commute", {}).get("end", [])
    if start and end: return "recorded"
    return "partial" if start or end or any(modules.get(key) for key in SUM_KEYS) else "blank"


def normalize(raw):
    if not isinstance(raw, dict): fail("请选择旧工具 JSON 对象")
    version = raw.get("version", 1)
    if type(version) is not int or not 1 <= version <= 6: fail("仅支持旧 JSON v1～v6")
    if not {"employees", "shifts", "daily"} <= raw.keys(): fail("备份缺少 employees、shifts 或 daily")
    data = deepcopy(raw)
    for key in ("employees", "shifts", "daily", "adjustments", "expenses", "shops", "formulas", "settlements", "cashRecords"):
        rows = data.setdefault(key, [])
        if not isinstance(rows, list) or len(rows) > 100000 or any(not isinstance(row, dict) for row in rows): fail(key + "须为记录列表")
    settings = data.setdefault("settings", {})
    if not isinstance(settings, dict): fail("settings格式无效")
    settings.setdefault("defaultRate", 70)
    settings.setdefault("shiftTypes", [{"name": name, "adSpend": ad} for name, ad in zip(SLOT_NAMES.values(), [0, 20, 20, 30])])
    settings.setdefault("shopSettings", {})
    if not data["formulas"]:
        data["formulas"] = [{"id": "legacy-default-formula", "name": "默认工资公式", "expr": DEFAULT_EXPR, "version": 1}]
    settings.setdefault("defaultFormulaId", data["formulas"][0].get("id"))
    for row in data["shifts"]:
        if not row.get("modules"):
            row["modules"] = {"commute": {"start": array(row.get("startData")), "end": array(row.get("endData"))}}
            for key, old in zip(SUM_KEYS, ("refunds", "transfers", "depositUsed", "depositNew", "cost", "afterSales")):
                value = number(row.get(old))
                row["modules"][key] = [value] if value else []
        modules = row["modules"]
        if not isinstance(modules, dict) or not isinstance(modules.get("commute", {}), dict): fail("班次七模块格式无效")
        commute = modules.setdefault("commute", {})
        for key in ("start", "end"): commute[key] = array(commute.get(key, []))
        checked = row.get("checkedModules") or {}
        if not isinstance(checked, dict): fail("核对标记格式无效")
        normalized_checked = {}
        for key in SUM_KEYS:
            modules[key] = array(modules.get(key, []))
            flags = checked.get(key, [])
            normalized_checked[key] = [flags if isinstance(flags, bool) else bool(flags[i]) if isinstance(flags, list) and i < len(flags) else False for i in range(len(modules[key]))]
        row["checkedModules"] = normalized_checked
    if version < 3:
        for row in data["daily"]:
            row.setdefault("refundManual", False); row.setdefault("transferManual", False)
    if version < 4:
        if not data["shops"]: data["shops"] = [{"id": "legacy-default-shop", "name": "默认店铺"}]
        for kind in ("shifts", "daily", "adjustments", "expenses"):
            for row in data[kind]: row.setdefault("shopId", data["shops"][0]["id"])
    if version < 5:
        fees = {}
        for key, value in (settings.get("monthFees") or {}).items():
            if len(key) == 7 and key[4] == "-": fees.setdefault(data["shops"][0]["id"], {})[key] = value
            else: fees[key] = value
        settings["monthFees"] = fees
    if version < 6:
        employees = {row.get("id"): row for row in data["employees"]}
        for row in data["shifts"]:
            employee = employees.get(row.get("empId"), {})
            if row.get("rateSnapshot") is None:
                rate = employee.get("rate")
                row["_rateSource"] = "backup.employee.rate (v5-to-v6 inferred)"
                if rate is None or rate == "":
                    rate = settings["shopSettings"].get(row.get("shopId"), {}).get("defaultRate", settings["defaultRate"])
                    row["_rateSource"] = "backup.settings.defaultRate (v5-to-v6 inferred)"
                row["rateSnapshot"] = number(rate)
            row.setdefault("empNameSnapshot", employee.get("name", "已删除员工"))
        for row in data["adjustments"]: row.setdefault("empNameSnapshot", employees.get(row.get("empId"), {}).get("name", "已删除员工"))
        groups = {}
        for row in data["daily"]: groups.setdefault((row.get("shopId"), row.get("date")), []).append(row)
        merged = []
        for rows in groups.values():
            row = deepcopy(rows[0])
            if len(rows) > 1:
                row["mergedOriginals"] = rows
                for key in ("liushui", "transfer", "refund", "cost", "adSpend", "fencheng"): row[key] = round2(ordered_sum(item.get(key, 0) for item in rows))
                row["refundManual"] = row["transferManual"] = True
            merged.append(row)
        data["daily"] = merged
    data["version"] = 6
    return data


def shift_calculation(data, row):
    settings = data["settings"]
    employee = next((item for item in data["employees"] if item.get("id") == row.get("empId")), {})
    rate = row.get("rateSnapshot")
    rate_source = "backup.shift.rateSnapshot"
    if rate is None:
        rate = employee.get("rate"); rate_source = "backup.employee.rate"
        if rate is None or rate == "":
            rate = settings.get("shopSettings", {}).get(row.get("shopId"), {}).get("defaultRate", settings.get("defaultRate", 70)); rate_source = "backup.settings.defaultRate"
    rate = number(rate)
    if not 0 <= rate <= 100: fail("旧账比例须在0～100%")
    formula = next((item for item in data["formulas"] if item.get("id") == row.get("formulaId")), None)
    formula_source = "backup.shift.formulaId"
    if formula is None:
        formula = next((item for item in data["formulas"] if item.get("id") == settings.get("defaultFormulaId")), data["formulas"][0]); formula_source = "backup.settings.defaultFormulaId"
    expr = row.get("_formulaExprSnapshot") or formula.get("expr", DEFAULT_EXPR)
    compile_formula(expr)
    values = module_values(row)
    variables = values | {"rate": rate / 100, "adSpend": number(row.get("adSpend", 0))}
    amount = evaluate_legacy_formula(expr, variables).amount_cents
    return amount, {"rate": rate, "rateSource": row.get("_rateSource", rate_source), "formulaSource": row.get("_formulaSource", formula_source),
                    "formulaExpr": expr, "values": values, "adSpend": variables["adSpend"], "inputState": input_state(row),
                    "completionStatus": "unknown", "publicationStatus": "unknown", "paymentStatus": "unknown"}


def snapshot_results(data):
    """Compare the old program's full input set, including blank/future rows."""
    shifts = {}
    for index, row in enumerate(data["shifts"]): shifts[str(row.get("id") or index)] = shift_calculation(data, row)[0]
    employees = list(dict.fromkeys([row["id"] for row in data["employees"]] + [row["empId"] for row in data["shifts"] + data["adjustments"]]))
    months = sorted({row["date"][:7] for kind in ("shifts", "daily", "adjustments", "expenses") for row in data[kind]})
    wages = {}
    def wage(emp, month, shop=None):
        rows = [row for row in data["shifts"] if row["empId"] == emp and row["date"].startswith(month) and (shop is None or row["shopId"] == shop)]
        base = ordered_sum((yuan(shifts[str(row.get("id") or data["shifts"].index(row))]) for row in rows), rounded=True)
        adjs = [row for row in data["adjustments"] if row["empId"] == emp and row["date"].startswith(month) and (shop is None or row["shopId"] == shop)]
        bonus = ordered_sum((row.get("amount", 0) for row in adjs if row["nature"] == "bonus"), rounded=True)
        deduction = ordered_sum((row.get("amount", 0) for row in adjs if row["nature"] != "bonus"), rounded=True)
        return round2(base + bonus - deduction)
    for month in months:
        for emp in employees:
            if any(row.get("empId") == emp and row["date"].startswith(month) for row in data["shifts"] + data["adjustments"]): wages[emp + "/" + month] = cents(wage(emp, month))
    profits = {}
    for shop in data["shops"]:
        sid = shop["id"]
        for month in months:
            rows = [row for row in data["daily"] if row["shopId"] == sid and row["date"].startswith(month)]
            values = {key: ordered_sum(row.get(key, 0) for row in rows) for key in ("liushui", "transfer", "refund", "cost", "adSpend")}
            op = round2(values["liushui"] + values["transfer"] - values["refund"] - values["cost"] - values["adSpend"])
            expenses = [row for row in data["expenses"] if row["shopId"] == sid and row["date"].startswith(month)]
            expense = ordered_sum(row.get("amount", 0) for row in expenses if row["nature"] == "expense")
            income = ordered_sum(row.get("amount", 0) for row in expenses if row["nature"] == "income")
            wage_total = ordered_sum((wage(emp, month, sid) for emp in employees), rounded=True)
            fee = round2(number(settings_fees(data).get(sid, {}).get(month, 0)))
            profits[sid + "/" + month] = cents(round2(op - wage_total - expense + income - fee))
    return {"shifts": shifts, "employeeMonths": wages, "shopMonths": profits}


def settings_fees(data):
    fees = data.get("settings", {}).get("monthFees") or {}
    if not isinstance(fees, dict) or any(not isinstance(value, dict) for value in fees.values()): fail("monthFees须按店铺和月份组织")
    return fees
