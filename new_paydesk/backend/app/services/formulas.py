"""Immutable formula versions and pure preview adapter."""
from decimal import Decimal
from uuid import uuid4

from app.core.errors import AppError
from app.services import m3_common
from app.services.m4_common import dumps, event, history, safe_amounts
from app.services.schedules import epoch_iso

VARIABLES = [
    ("commute", ["a", "上下班"], "上下班差额"), ("refund", ["b", "退款"], "退款"),
    ("transfer", ["c", "转账"], "转账"), ("commission", ["d", "佣金", "顾客用存款"], "顾客用存款"),
    ("deposit", ["e", "存款", "顾客存款"], "顾客存款"), ("cost", ["f", "成本"], "成本"),
    ("afterSales", ["g", "售后"], "售后"), ("rate", ["r", "提成比例", "提成"], "提成比例"),
    ("adSpend", ["t", "投流", "投流费"], "投流费"),
]


def get(conn, identifier, active=False):
    row = conn.execute("SELECT * FROM formulas WHERE id=?", (identifier,)).fetchone()
    if not row:
        raise AppError("NOT_FOUND", 404, "公式不存在")
    if active and row["status"] != "active":
        raise AppError("FORMULA_CONFLICT", 409, "已归档公式不可用于新选择")
    return row


def default_id(conn):
    return conn.execute("SELECT id FROM formulas WHERE is_default=1").fetchone()[0]


def item(conn, row):
    name = conn.execute("SELECT name FROM users WHERE id=?", (row["created_by"],)).fetchone()
    return {"id": row["id"], "version": row["version"], "name": row["name"], "expr": row["expr"], "note": row["note"],
            "status": row["status"], "isDefault": bool(row["is_default"]), "parentFormulaId": row["parent_formula_id"],
            "createdBy": row["created_by"], "createdByName": name[0] if name else None,
            "createdAt": epoch_iso(row["created_at"]), "archivedAt": epoch_iso(row["archived_at"]) if row["archived_at"] else None}


def listing(conn, include_archived):
    rows = conn.execute("SELECT * FROM formulas WHERE ? OR status='active' ORDER BY version DESC", (include_archived,))
    return {"defaultFormulaId": default_id(conn), "items": [item(conn, row) for row in rows],
            "events": history(conn, "formula_events", "1=1", ()),
            "supportedVariables": [{"key": key, "aliases": [key, *aliases], "label": label,
                "unitDescription": "精确比例，7000 基点为 0.7" if key == "rate" else "精确元，输入整数分除以 100"} for key, aliases, label in VARIABLES],
            "supportedFunctions": [{"name": name, "signature": signature, "description": description} for name, signature, description in (
                ("ROUND", "ROUND(x, n=0)", "按所选模式舍入"), ("MIN", "MIN(a, b, ...)", "最小值"),
                ("MAX", "MAX(a, b, ...)", "最大值"), ("ABS", "ABS(x)", "绝对值"), ("IF", "IF(condition, a, b)", "条件选择"))]}


def record(conn, actor, identifier, action, reason, before):
    after = item(conn, get(conn, identifier))
    event(conn, "formula_events", "formula_id,action,actor_id,reason,before_json,after_json",
          (identifier, action, actor["id"], reason, dumps(before) if before else None, dumps(after)))
    return {"formula": after, "defaultFormulaId": default_id(conn)}


def create(conn, actor, body):
    if body.parent_formula_id:
        get(conn, body.parent_formula_id)
    version = conn.execute("SELECT COALESCE(MAX(version),0)+1 FROM formulas").fetchone()[0]
    identifier = "formula_" + uuid4().hex
    if body.set_as_default:
        conn.execute("UPDATE formulas SET is_default=0 WHERE is_default=1")
    conn.execute("INSERT INTO formulas(id,version,name,expr,note,status,is_default,parent_formula_id,created_by,created_at) VALUES(?,?,?,?,?,'active',?,?,?,?)",
        (identifier, version, body.name, body.expr, body.note, int(body.set_as_default), body.parent_formula_id, actor["id"], m3_common.now_epoch()))
    return record(conn, actor, identifier, "clone" if body.parent_formula_id else "create", body.reason, None)


def change(conn, actor, identifier, body, action):
    row = get(conn, identifier, active=True)
    before = item(conn, row)
    if action == "archive":
        if row["is_default"]:
            raise AppError("FORMULA_DEFAULT_PROTECTED", 409, "默认公式不能归档，请先切换默认公式")
        conn.execute("UPDATE formulas SET status='archived',archived_at=? WHERE id=?", (m3_common.now_epoch(), identifier))
    else:
        if row["is_default"]:
            raise AppError("FORMULA_CONFLICT", 409, "该公式已是默认公式")
        conn.execute("UPDATE formulas SET is_default=0 WHERE is_default=1")
        conn.execute("UPDATE formulas SET is_default=1 WHERE id=?", (identifier,))
    return record(conn, actor, identifier, action, body.reason, before)


def preview(body):
    from app.services.formula_engine import evaluate_formula
    safe_amounts(body, "试算输入")
    raw = body.variables.model_dump(by_alias=False)
    names = {"commute": "commute_cents", "refund": "refund_cents", "transfer": "transfer_cents", "commission": "commission_cents",
             "deposit": "deposit_cents", "cost": "cost_cents", "afterSales": "after_sales_cents", "adSpend": "ad_spend_cents"}
    variables = {key: Decimal(raw[field]) / 100 for key, field in names.items()}
    variables["rate"] = Decimal(raw["rate_bp"]) / 10000
    result = evaluate_formula(body.expr, variables, body.rounding_mode)
    return safe_amounts({"valid": True, "roundingMode": body.rounding_mode, "normalizedVariables": result.normalized_variables,
                        "unroundedYuan": result.unrounded_yuan, "amountCents": result.amount_cents})
