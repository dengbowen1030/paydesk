"""One transactional mutation boundary for M4 business operations."""
from fastapi.responses import JSONResponse

from app.core.audit import record_audit
from app.core.db import request_db
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.services.m2_common import request_hash
from app.services.m4_common import safe_amounts


def audit_before(conn, action, target):
    """Read the actual persisted state before mutation, never the request body."""
    from app.services import adjustments, business, formulas, payroll, reviews, wages
    if action == "review.shop":
        shift_id, shop_id = target.rsplit("/", 1)
        row = conn.execute("SELECT * FROM review_shops WHERE shift_id=? AND shop_id=?", (shift_id, shop_id)).fetchone()
        return reviews.review_document(conn, row)
    if action == "review.business":
        row = conn.execute("SELECT * FROM business_entries WHERE id=?", (target,)).fetchone()
        return {**business._base_item(conn, row), **business.rejection(conn, target)} if row else None
    if action in {"formula.default", "formula.archive"}:
        row = conn.execute("SELECT * FROM formulas WHERE id=?", (target,)).fetchone()
        return formulas.item(conn, row) if row else None
    if action == "payroll.inputs":
        return {"items": [{"shopId": row["shop_id"], "rateBp": row["rate_bp"], "adCents": row["ad_cents"],
            "formulaId": row["formula_id"], "version": row["version"]} for row in conn.execute("SELECT * FROM payroll_shop_inputs WHERE shift_id=? ORDER BY shop_id", (target,))]}
    if action == "payroll.snapshot":
        return {"snapshots": [payroll.snapshot_item(conn, row) for row in conn.execute("SELECT * FROM payroll_shop_snapshots WHERE shift_id=? AND is_latest=1 ORDER BY shop_id", (target,))]}
    if action == "payroll.week.confirm":
        from app.services.public_weeks import week_range
        start, employee_id = target.split("/", 1)
        return {"snapshots": [payroll.snapshot_item(conn, row) for row in conn.execute(
            """SELECT p.* FROM payroll_shop_snapshots p JOIN schedules s ON s.id=p.shift_id
               WHERE s.employee_id=? AND s.status='active' AND s.date BETWEEN ? AND ? AND p.is_latest=1
               ORDER BY s.date, s.id, p.shop_id""", (employee_id, *week_range(start)),
        )]}
    if action in {"adjustment.update", "adjustment.void"}:
        row = conn.execute("SELECT * FROM adjustments WHERE id=?", (target,)).fetchone()
        return adjustments.item(conn, row, False) if row else None
    if action == "wage.confirm":
        employee_id, month = target.rsplit("/", 1)
        row = conn.execute("SELECT * FROM wage_statements WHERE employee_id=? AND month=? AND published_at IS NULL AND cancelled_at IS NULL", (employee_id, month)).fetchone()
        return wages.financial_record(row) if row else None
    if action.startswith("wage."):
        row = conn.execute("SELECT * FROM wage_statements WHERE id=?", (target,)).fetchone()
        if row:
            return {**wages.financial_record(row), "payments": [wages.payment_item(conn, item) for item in conn.execute("SELECT * FROM wage_payments WHERE statement_id=? ORDER BY id", (target,))]}
    return None


def read(request, model, operation):
    actor = require_session(request)
    with request_db(request) as conn:
        result = safe_amounts(operation(conn, actor))
        return model.model_validate(result)


def mutate(request, body, model, operation, *, action, target="", status=200):
    endpoint = request.method + " " + request.scope["route"].path
    intent = body
    if action == "review.shop":
        # Old clients omit item lists. Preserve their hashes and distinguish an explicit [] (clear).
        omitted = {"start_extra_items", "end_extra_items"} - body.model_fields_set
        intent = body.model_dump(mode="json", by_alias=True, exclude=omitted)
    hashed = request_hash(intent, **request.path_params)
    request_id = request.headers["X-Request-Id"]
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request, conn, manager=True)
        prior = replay(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=hashed)
        if prior:
            safe_amounts(prior.body)
            return JSONResponse(status_code=prior.status, content=prior.body)
        safe_amounts(body, "请求")
        before = safe_amounts(audit_before(conn, action, str(target)))
        result = model.model_validate(safe_amounts(operation(conn, actor)))
        payload = result.model_dump(mode="json", by_alias=True)
        safe_amounts(payload)
        if not target:
            target = next((payload[key]["id"] for key in ("formula", "adjustment") if key in payload), "")
        record_audit(conn, actor_id=actor["id"], action=action, target_type=action.split(".")[0],
                     target_id=str(target), reason=body.reason, before=before, after=payload, ip=client_ip(request))
        remember(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=hashed,
                 response=StoredResponse(status=status, body=payload))
        return result
