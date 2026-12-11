import json
import pytest

from m4_helpers import M4World
from m2_helpers import assert_error

SAFE = 9007199254740991


@pytest.mark.parametrize("amount", [SAFE, -SAFE])
def test_formula_safe_cent_endpoints_are_exact(client, monkeypatch, amount):
    w = M4World(client, monkeypatch)
    response = w.call("m0", "POST", "/formulas/evaluate", {"expr": "commute", "variables": {"commuteCents": amount}})
    assert response.status_code == 200, response.text
    assert response.json()["amountCents"] == amount
    overflow = amount + (1 if amount > 0 else -1)
    assert_error(w.call("m0", "POST", "/formulas/evaluate", {"expr": "commute", "variables": {"commuteCents": overflow}}), "VALIDATION_ERROR", 422)


def test_per_shop_sum_overflow_rejects_snapshot_without_partial_rows(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready(shops=["A", "B"], start=0, end=4503599627370496)
    prior = w.payroll(shift)
    w.sql("UPDATE users SET rate_bp=10000 WHERE id='e0'")
    w.sql("UPDATE payroll_settings SET ad_morning_cents=0")
    assert_error(w.call("m0", "GET", f"/shifts/{shift['id']}/payroll"), "VALIDATION_ERROR", 422)
    body = {"sourceHash": prior["sourceHash"], "latestRevision": 0, "shopInputVersions": {"A": 0, "B": 0}, "reason": "越界合计"}
    assert_error(w.call("m0", "POST", f"/shifts/{shift['id']}/payroll/snapshots", body), "VALIDATION_ERROR", 422)
    assert not w.sql("SELECT * FROM payroll_shop_snapshots")
    assert_error(w.call("m0", "GET", "/payroll/monthly?month=2026-12"), "VALIDATION_ERROR", 422)


def test_snapshot_row_and_frozen_amount_must_agree(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    assert w.snapshot(shift).status_code == 201
    w.sql("UPDATE payroll_shop_snapshots SET amount_cents=amount_cents+1")
    assert_error(w.call("m0", "GET", f"/shifts/{shift['id']}/payroll"), "PAYROLL_CONFLICT")
    assert_error(w.call("m0", "GET", "/wages/2026-12/employees/e0"), "PAYROLL_CONFLICT")


@pytest.mark.parametrize("column", ["target_total_cents", "amount_cents"])
def test_pending_amount_mismatch_is_stale_even_when_hash_matches(client, monkeypatch, column):
    w = M4World(client, monkeypatch)
    assert w.adjustment().status_code == 201
    statement = w.confirm().json()["statement"]
    w.sql(f"UPDATE wage_statements SET {column}={column}+1 WHERE id=?", (statement["id"],))
    detail = w.wage_detail()
    assert detail["pendingIsStale"]
    assert_error(w.call("m0", "POST", f"/wages/statements/{statement['id']}/publish", {"version": 1, "reason": "金额不一致"}), "WAGE_STATEMENT_STALE")
    assert not w.sql("SELECT * FROM wages")


def test_nested_legacy_yuan_projects_exactly_and_rejects_fractional_cent(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    def insert(value):
        w.sql("INSERT INTO review_events(entity_type,entity_id,actor_id,reason,before_json,after_json,created_at) VALUES('shop',?,'m0','历史',NULL,?,?)", (shift["id"] + "/A", value, w.now))
    insert('{"nested":{"startAmount":90071992547409.91,"endAmount":0}}')
    response = w.call("m0", "GET", f"/shifts/{shift['id']}/review")
    assert response.status_code == 200, response.text
    assert response.json()["shops"][0]["history"][0]["after"]["nested"]["startCents"] == SAFE
    insert('{"nested":{"amount":1.001}}')
    assert_error(w.call("m0", "GET", f"/shifts/{shift['id']}/review"), "VALIDATION_ERROR", 422)


def test_all_wage_read_projections_reject_unsafe_stored_money(client, monkeypatch):
    w = M4World(client, monkeypatch)
    assert w.adjustment().status_code == 201
    statement = w.publish(w.confirm().json()["statement"])
    w.sql("UPDATE wage_statements SET amount_cents=? WHERE id=?", (SAFE + 1, statement["id"]))
    for actor, path in (("e0", "/wages"), ("m0", "/wages?month=2026-12"), ("m0", "/wages/2026-12/employees/e0")):
        assert_error(w.call(actor, "GET", path), "VALIDATION_ERROR", 422)


def test_mutation_audit_keeps_actual_before_and_after_amounts(client, monkeypatch):
    w = M4World(client, monkeypatch)
    row = w.adjustment(10000).json()["adjustment"]
    changed = w.change_adjustment(row, amountCents=20000)
    assert changed.status_code == 200, changed.text
    audit = w.sql("SELECT * FROM audit_logs WHERE action='adjustment.update'")[0]
    assert json.loads(audit["before_json"])["amountCents"] == 10000
    assert json.loads(audit["after_json"])["adjustment"]["amountCents"] == 20000
    creation = w.sql("SELECT * FROM audit_logs WHERE action='adjustment.create'")[0]
    assert creation["target_id"] == row["id"]


@pytest.mark.parametrize("sql,code,status", [
    ("UPDATE users SET status='disabled' WHERE id='m0'", "ACCOUNT_NOT_APPROVED", 403),
    ("UPDATE users SET role='employee' WHERE id='m0'", "FORBIDDEN", 403),
    ("DELETE FROM sessions WHERE user_id='m0'", "AUTH_REQUIRED", 401),
])
def test_waiting_mutation_rechecks_revocation_inside_transaction(client, monkeypatch, sql, code, status):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event
    from app.api.v1 import dependencies
    from app.core.locks import write_lock
    w = M4World(client, monkeypatch)
    authenticated = Event()
    original = dependencies.require_session
    def observe(*args, **kwargs):
        result = original(*args, **kwargs)
        authenticated.set()
        return result
    monkeypatch.setattr(dependencies, "require_session", observe)
    with ThreadPoolExecutor(max_workers=1) as pool:
        with write_lock:
            future = pool.submit(w.adjustment)
            assert authenticated.wait(5)
            w.sql(sql)
        assert_error(future.result(timeout=10), code, status)
    assert not w.sql("SELECT * FROM adjustments")
    assert not w.sql("SELECT * FROM idempotency_keys")


def test_business_history_never_truncates_old_fractional_cents_in_m4(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    entry = w.business(shift)
    w.sql("UPDATE business_versions SET after_json=? WHERE entry_id=?", ('{"amount":1.001}', entry["id"]))
    for suffix in ("review", "payroll"):
        assert_error(w.call("m0", "GET", f"/shifts/{shift['id']}/{suffix}"), "VALIDATION_ERROR", 422)


def test_zero_original_with_real_sources_is_frozen_but_never_payable(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    assert w.inputs(shift, rate=0, ad=0).status_code == 200
    assert w.snapshot(shift).status_code == 201
    statement = w.confirm().json()["statement"]
    assert statement["kind"] == "original" and statement["amountCents"] == 0
    assert_error(w.confirm(), "WAGE_CONFLICT")
    statement = w.publish(statement)
    assert_error(w.call("m0", "POST", f"/wages/statements/{statement['id']}/payments", {
        "version": statement["version"], "amountCents": 1, "paidOn": w.date, "method": "cash", "reason": "零首单不可发"}), "WAGE_PAYMENT_INVALID")
    assert_error(w.confirm(), "WAGE_NO_DIFFERENCE")


def test_idempotent_intent_conflict_precedes_business_validation(client, monkeypatch):
    w = M4World(client, monkeypatch)
    key = "m4-formula-reused-key-0001"
    body = {"name": "固定意图", "expr": "1+1", "reason": "测试"}
    assert w.call("m0", "POST", "/formulas", body, key).status_code == 201
    assert_error(w.call("m0", "POST", "/formulas", {**body, "expr": "UNKNOWN()"}, key), "VERSION_CONFLICT")
    adjustment = {"shopId":"A", "employeeId":"e0", "date":w.date, "type":"临时奖惩", "nature":"bonus", "amountCents":100, "reason":"不同端点"}
    assert_error(w.call("m0", "POST", "/adjustments", adjustment, key), "VERSION_CONFLICT")
