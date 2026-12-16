"""Exact public money boundaries and shared M4 projections."""
from decimal import Decimal, InvalidOperation
import hashlib
import json

from app.core.errors import AppError
from app.services import m3_common
from app.services.schedules import epoch_iso

MAX_SAFE_CENTS = 9007199254740991


def money(value, location="金额"):
    if type(value) is not int or abs(value) > MAX_SAFE_CENTS:
        raise AppError("VALIDATION_ERROR", 422, f"{location}须为安全范围内整数分（绝对值不超过 {MAX_SAFE_CENTS}）")
    return value


def total(values, location="合计金额"):
    result = 0
    for value in values:
        result = money(result + money(value, location), location)
    return result


def safe_amounts(value, location="数据", monetary=False):
    """Check typed fields and monetary dictionaries in arbitrary frozen history."""
    if hasattr(value, "model_dump"):
        value = value.model_dump(mode="json", by_alias=True)
    if isinstance(value, dict):
        for key, child in value.items():
            label = str(key)
            scoped = monetary or label.endswith(("Cents", "_cents")) or label in {"shopAmounts", "historyWages"}
            safe_amounts(child, location + "." + label, scoped)
    elif isinstance(value, list):
        for index, child in enumerate(value):
            safe_amounts(child, f"{location}[{index}]", monetary)
    elif monetary and value is not None:
        money(value, location)
    return value


def dumps(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def digest(value):
    return hashlib.sha256(dumps(value).encode()).hexdigest()


def project_history(value):
    """Convert old yuan fields recursively without a binary float operation."""
    if isinstance(value, list):
        result = [project_history(item) for item in value]
    elif isinstance(value, dict):
        result = {}
        for key, item in value.items():
            target = {"startAmount": "startCents", "endAmount": "endCents", "amount": "amountCents",
                      "adAmount": "adCents", "ratePercent": "rateBp"}.get(key)
            if target:
                if item is None:
                    result[target] = None
                else:
                    try:
                        cents = Decimal(str(item)) * 100
                        if not cents.is_finite() or cents != cents.to_integral_value():
                            raise ValueError()
                        result[target] = money(int(cents), "历史." + target)
                    except (InvalidOperation, ValueError, OverflowError):
                        raise AppError("VALIDATION_ERROR", 422, "历史." + target + "无法精确转换为整数分") from None
            else:
                result[key] = project_history(item)
    else:
        result = value
    safe_amounts(result, "历史")
    return result


def history(conn, table, where, parameters, *, action=True):
    result = []
    for row in conn.execute(f"SELECT e.*,u.name AS actor_name FROM {table} e JOIN users u ON u.id=e.actor_id WHERE {where} ORDER BY e.id DESC", parameters):
        item = {"id": row["id"], "actorName": row["actor_name"], "reason": row["reason"],
                "createdAt": epoch_iso(row["created_at"]),
                "before": project_history(json.loads(row["before_json"], parse_float=Decimal)) if row["before_json"] else None,
                "after": project_history(json.loads(row["after_json"], parse_float=Decimal))}
        if action:
            item["action"] = row["action"]
        result.append(item)
    return result


def manager_business_item(conn, row):
    """Project M3 records for M4 without passing legacy amounts through float."""
    from app.services import business
    result = business._base_item(conn, row)
    result["canEdit"] = (
        result.get("withdrawnAt") is None
        and not (row["type"] == "salaryTransfer" and row["checked_status"] == "confirmed")
        and all(m3_common.get_shift(conn, row[key])["status"] == "active" for key in ("source_shift_id", "target_shift_id"))
    )
    result["history"] = []
    for item in history(conn, "business_versions", "e.entry_id=?", (row["id"],), action=False):
        item.pop("id")
        item["before"] = business._public_history(item["before"])
        item["after"] = business._public_history(item["after"])
        result["history"].append(item)
    return safe_amounts(result)


def person(conn, identifier):
    row = conn.execute("SELECT * FROM users WHERE id=?", (identifier,)).fetchone()
    if row is None:
        raise AppError("NOT_FOUND", 404, "员工不存在")
    return row


def shop_name(conn, identifier):
    row = conn.execute("SELECT name FROM shops WHERE id=?", (identifier,)).fetchone()
    if row is None:
        raise AppError("NOT_FOUND", 404, "店铺不存在")
    return row[0]


def check_month(month):
    if not month or len(month) != 7 or not 1 <= int(month[:4]) <= 9999 or not 1 <= int(month[5:]) <= 12:
        raise AppError("VALIDATION_ERROR", 422, "month须为有效年月")
    return month


def event(conn, table, columns, values):
    conn.execute(f"INSERT INTO {table}({columns},created_at) VALUES({','.join('?' for _ in values)},?)", (*values, m3_common.now_epoch()))
