"""Employee-week confirmation uses the existing per-shift calculation and revisions."""
import json

from app.core.errors import AppError
from app.schemas.payroll import GeneratePayrollSnapshotRequest
from app.services import m3_common, payroll, public_weeks, schedules
from app.services.m4_common import MAX_SAFE_CENTS, dumps, event, total


_STANDARD_EXPR = "ROUND((上下班-退款+转账+佣金-存款-成本-售后)*提成比例-投流费,2)"


def _shifts(conn, start, employee_id=None):
    monday, sunday = public_weeks.week_range(start)
    if monday != start:
        raise AppError("VALIDATION_ERROR", 422, "核算周必须从周一开始")
    query = "SELECT * FROM schedules WHERE status='active' AND date BETWEEN ? AND ?"
    params = [monday, sunday]
    if employee_id is not None:
        query += " AND employee_id=?"
        params.append(employee_id)
    return sorted(conn.execute(query, params), key=lambda row: (
        row["date"], list(schedules.SLOTS).index(row["slot"]), row["employee_id"], row["id"]))


def _input_versions(doc):
    return {unit["shopId"]: unit["inputVersion"] for unit in doc["shops"]}


def _standard_breakdown(doc):
    # Display fields only. Custom formulas need not deduct ad spend or use this base.
    if not doc["readyForSnapshot"] or any(
        "".join(u["formulaExpr"].split()) != _STANDARD_EXPR for u in doc["shops"]
    ):
        return None, None
    rows = [unit["previewCalculation"] for unit in doc["shops"]]
    performance = sum(
        row["commuteCents"] - row["refundCents"] + row["transferCents"] + row["commissionCents"]
        - row["depositCents"] - row["costCents"] - row["afterSalesCents"] for row in rows
    )
    ad = sum(row["adCents"] for row in rows)
    # An optional display subtotal can exceed JS precision even when net pay is valid.
    return (performance if abs(performance) <= MAX_SAFE_CENTS else None,
            ad if ad <= MAX_SAFE_CENTS else None)


def _business_breakdown(doc):
    if not doc["readyForSnapshot"]:
        return None
    # Use one revision for the entire shift. Custom formulas can still display
    # their raw inputs without implying how each input affects the commission.
    frozen = doc["hasSnapshot"] and not doc["stale"]
    rows = [unit["latestSnapshot"]["calculation"] if frozen else unit["previewCalculation"]
            for unit in doc["shops"]]
    if not rows or any(row is None for row in rows):
        return None
    result = {}
    for field in ("commuteCents", *payroll.MODULES.values(), "adCents"):
        amount = sum(row[field] for row in rows)
        result[field] = amount if abs(amount) <= MAX_SAFE_CENTS else None
    return result


def _item(shift, doc):
    units = doc["shops"]
    performance, ad = _standard_breakdown(doc)
    return {
        "shift": shift,
        **{key: doc[key] for key in ("readyForSnapshot", "hasSnapshot", "stale", "latestRevision", "issues",
                                      "totalPreviewCents", "totalSnapshotCents", "sourceHash")},
        "shopAmounts": {u["shopId"]: u["previewCalculation"]["amountCents"] if u["previewCalculation"] else None
                        for u in units},
        "shopInputVersions": _input_versions(doc),
        "reviewComplete": bool(units) and all(
            u["reviewChecked"] and u["commuteCents"] is not None and not u["pendingBusinessCount"] for u in units
        ),
        "performanceCents": performance, "adCents": ad,
        "breakdown": _business_breakdown(doc),
    }


def overview(conn, start):
    # Keep the roster, versions, totals and history on the same SQLite read snapshot.
    with conn:
        conn.execute("BEGIN")
        rows = _shifts(conn, start)
        shifts = schedules.schedule_items(conn, rows, manager=True)
        items = [_item(shift, payroll.state(conn, row)) for shift, row in zip(shifts, rows, strict=True)]
        history = [json.loads(r["after_json"]) for r in conn.execute(
            "SELECT after_json FROM payroll_events WHERE kind='week_confirm' AND target_id=? ORDER BY id DESC",
            (start,),
        )]
    return {"weekStart": start, "items": items, "history": history}


def confirm(conn, actor, body):
    """Called inside m4_common.mutate's transaction. No client amounts or store filters."""
    rows = _shifts(conn, body.week_start, body.employee_id)
    expected = {item.shift_id: item for item in body.items}
    if not rows or set(expected) != {row["id"] for row in rows}:
        raise AppError("VERSION_CONFLICT", 409, "本周排班已变化，请刷新后确认该员工全部班次")

    checked = []
    for shift in rows:
        item = expected[shift["id"]]
        doc = payroll.state(conn, shift)
        if (item.source_hash != doc["sourceHash"] or item.latest_revision != doc["latestRevision"]
                or item.shop_input_versions != _input_versions(doc)):
            raise AppError("VERSION_CONFLICT", 409, "本周工资依据已变化，请刷新后重新确认")
        if not doc["readyForSnapshot"]:
            raise AppError("PAYROLL_NOT_READY", 409, f"{shift['date']} 班次尚未全部核对或计薪参数未配置")
        checked.append((shift, item, doc))
    if all(doc["hasSnapshot"] and not doc["stale"] for _, _, doc in checked):
        raise AppError("PAYROLL_CONFLICT", 409, "该员工本周工资已确认，无需重复确认")

    items = []
    for shift, item, doc in checked:
        if not doc["hasSnapshot"] or doc["stale"]:
            doc = payroll.generate(conn, actor, shift["id"], GeneratePayrollSnapshotRequest(
                sourceHash=item.source_hash, latestRevision=item.latest_revision,
                shopInputVersions=item.shop_input_versions, reason=body.reason,
            ))
        items.append({
            "shiftId": shift["id"], "date": shift["date"], "slot": shift["slot"],
            "shopNames": [unit["shopName"] for unit in doc["shops"]],
            "amountCents": doc["totalSnapshotCents"], "revision": doc["latestRevision"],
        })
    result = {
        "weekStart": body.week_start, "employeeId": body.employee_id,
        "actorName": actor["name"], "createdAt": schedules.epoch_iso(m3_common.now_epoch()),
        "totalCents": total((item["amountCents"] for item in items), "周工资"), "items": items,
    }
    event(conn, "payroll_events", "kind,target_id,actor_id,reason,before_json,after_json",
          ("week_confirm", body.week_start, actor["id"], body.reason, None, dumps(result)))
    return result
