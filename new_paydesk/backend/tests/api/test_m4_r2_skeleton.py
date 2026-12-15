"""All 40 R1 acceptance scenarios now exercise real HTTP/SQLite behavior."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import json
from uuid import uuid4

import pytest
from app.core.db import connect_db
from m4_helpers import M4World
from m2_helpers import assert_error
from test_m4_reviews_runtime import (
    test_review_draft_confirm_and_readiness as test_review_saves_draft_then_confirms_current_proofs_and_amounts,
    test_review_requires_both_proofs as test_review_confirm_rejects_either_missing_proof_image,
    test_review_rejects_old_proof_version_and_business_state as test_review_rejects_proof_versions_from_before_a_revision,
)
from test_m4_catalogs_runtime import (
    test_formula_catalog_immutability_and_guards as test_formula_default_switch_and_archive_protect_current_default,
    test_adjustment_crud_names_and_locks as test_adjustment_crud_covers_all_types_and_both_natures_with_soft_void,
)
from test_m4_wages_runtime import (
    test_wage_difference_refresh_zero_and_frozen_publication as test_wage_unique_difference_full_stale_refresh_and_zero_difference_lifecycle,
)


def ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json()


def expression(w, expr, **extra):
    return w.call("m0", "POST", "/formulas/evaluate", {"expr": expr, **extra})


def formula(w, expr="a*r-t", **extra):
    return ok(w.call("m0", "POST", "/formulas", {"name": "验收公式", "expr": expr, "reason": "新增公式", **extra}), 201)["formula"]


def original(w, amount=100000, actor="e0"):
    adjustment = ok(w.adjustment(amount, actor=actor), 201)["adjustment"]
    return adjustment, w.publish(ok(w.confirm(actor))["statement"])


def payment(w, statement, amount, method="bank", **extra):
    return w.call("m0", "POST", f"/wages/statements/{statement['id']}/payments", {
        "version": statement["version"], "amountCents": amount, "paidOn": w.date, "method": method, "reason": "发放测试", **extra})


def test_review_daily_overview_reports_shop_and_business_readiness(client, monkeypatch):
    w = M4World(client, monkeypatch)
    first, second = w.ready(shops=["A", "B"]), w.ready(actor="e1", legacy=True)
    entry = w.business(first, second)
    doc = ok(w.call("m0", "GET", f"/reviews/overview?date={w.date}&shopId=A"))
    rows = {row["shift"]["id"]: row for row in doc["items"]}
    assert doc["todayBeijing"] == w.date
    assert rows[first["id"]]["ready"] and rows[first["id"]]["totalShopCount"] == 2
    assert rows[second["id"]]["pendingBusinessCount"] == 1 and not rows[second["id"]]["ready"]
    ok(w.call("m0", "POST", f"/business-entries/{entry['id']}/review", {"action": "confirm", "version": 1, "reason": "确认"}))
    rows = ok(w.call("m0", "GET", f"/reviews/overview?date={w.date}"))["items"]
    assert all(row["ready"] for row in rows) and sum(row["confirmedBusinessCount"] for row in rows) == 1


def test_review_confirms_and_resets_each_attributed_business_entry(client, monkeypatch):
    w = M4World(client, monkeypatch)
    source, target = w.ready(), w.ready(actor="e1", legacy=True)
    entry = w.business(source, target)
    assert not ok(w.call("m0", "GET", f"/shifts/{source['id']}/review"))["businessEntries"][0]["isAttributedToShift"]
    for action, state in (("confirm", "confirmed"), ("reset", "pending")):
        entry = ok(w.call("m0", "POST", f"/business-entries/{entry['id']}/review", {"action": action, "version": entry["version"], "reason": "状态测试"}))["entry"]
        assert entry["checkedStatus"] == state
        assert_error(w.call("m0", "POST", f"/business-entries/{entry['id']}/review", {"action": action, "version": entry["version"], "reason": "重复"}), "REVIEW_CONFLICT")
    assert len(entry["reviewHistory"]) == 2


def test_m3_revisions_invalidate_confirmed_review_workspace_state(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    entry = w.business(shift)
    entry = ok(w.call("m0", "POST", f"/business-entries/{entry['id']}/review", {"action": "confirm", "version": 1, "reason": "核对"}))["entry"]
    body = w.business_body(shift, shift, entry["fileIds"][0], version=entry["version"], reason="金额修订", amount=4000)
    ok(w.call("m0", "PUT", f"/business-entries/{entry['id']}", body))
    ok(w.revise_proof(shift))
    doc = ok(w.call("m0", "GET", f"/shifts/{shift['id']}/review"))
    assert not doc["ready"] and doc["shops"][0]["proofChangedSinceReview"]
    assert doc["businessEntries"][0]["checkedStatus"] == "pending"
    assert "startAmount" not in json.dumps(doc) and '"amount"' not in json.dumps(doc)


def test_formula_engine_resolves_every_standard_and_chinese_alias(client, monkeypatch):
    w = M4World(client, monkeypatch)
    groups = [("commuteCents", ["commute", "a", "上下班"]), ("refundCents", ["refund", "b", "退款"]),
        ("transferCents", ["transfer", "c", "转账"]), ("commissionCents", ["commission", "d", "佣金", "顾客用存款"]),
        ("depositCents", ["deposit", "e", "存款", "顾客存款"]), ("costCents", ["cost", "f", "成本"]),
        ("afterSalesCents", ["afterSales", "g", "售后"]), ("adSpendCents", ["adSpend", "t", "投流", "投流费"])]
    for field, aliases in groups:
        for alias in aliases:
            assert ok(expression(w, alias, variables={field: 12345}))["amountCents"] == 12345
    for alias in ("rate", "r", "提成比例", "提成"):
        assert ok(expression(w, alias, variables={"rateBp": 7000}))["amountCents"] == 70


def test_formula_engine_supports_functions_comparisons_and_operator_precedence(client, monkeypatch):
    w = M4World(client, monkeypatch)
    cases = [("1+2*3",700), ("-(1+2)*3",-900), ("mAx(1,mIn(4,3))+aBs(-2)",500),
        ("IF(2>1,4,5)",400), ("IF(2<1,4,5)",500), ("IF(2>=2,4,5)",400),
        ("IF(2<=2,4,5)",400), ("IF(2==2,4,5)",400), ("IF(2!=2,4,5)",500), ("rOuNd(1.235,2)",124)]
    for expr, expected in cases:
        assert ok(expression(w, expr))["amountCents"] == expected


def test_formula_division_by_zero_safely_returns_decimal_zero(client, monkeypatch):
    w = M4World(client, monkeypatch)
    for expr, expected in (("1/0",0),("-1/0",0),("0/0",0),("7+1/0",700)):
        assert ok(expression(w, expr))["amountCents"] == expected


def test_formula_round_half_up_preserves_negative_half_cent_precision(client, monkeypatch):
    w = M4World(client, monkeypatch)
    for expr, expected in (("ROUND(-1.125,2)",-113),("ROUND(1.125,2)",113)):
        assert ok(expression(w, expr))["amountCents"] == expected


def test_formula_legacy_js_round_matches_historical_negative_ties(client, monkeypatch):
    w = M4World(client, monkeypatch)
    for expr, expected in (("-1.125",-112),("1.125",113),("1.005",101),("10.075",1007)):
        assert ok(expression(w, expr, roundingMode="LEGACY_JS_ROUND"))["amountCents"] == expected


def test_formula_engine_rejects_unknown_names_and_malformed_syntax(client, monkeypatch):
    w = M4World(client, monkeypatch)
    for expr in ("unknown", "exec(1)", "1..2", "(1+2", "1 2", "a.__class__", "__import__('os')"):
        response = expression(w, expr)
        assert_error(response, "FORMULA_INVALID", 422)
        assert "位置" in response.json()["error"]["message"]
    assert ok(expression(w, "1+1"))["amountCents"] == 200
    assert len(w.sql("SELECT * FROM formulas")) == 1


def test_formula_engine_bounds_length_depth_round_precision_and_numeric_growth(client, monkeypatch):
    w = M4World(client, monkeypatch)
    for expr in ("("*40+"1"+")"*40, "1+"*200+"1", "ROUND(1,10000000)", "9"*50, "99999999999999*99999999999999"):
        assert_error(expression(w, expr), "FORMULA_INVALID", 422)
    assert_error(expression(w, "1"*1001), "VALIDATION_ERROR", 422)


def test_formula_creation_and_cloning_append_monotonically_numbered_versions(client, monkeypatch):
    w = M4World(client, monkeypatch)
    first = formula(w)
    second = formula(w, "a", parentFormulaId=first["id"])
    assert (first["version"], second["version"], second["parentFormulaId"]) == (2,3,first["id"])
    with ThreadPoolExecutor(max_workers=2) as pool:
        created = list(pool.map(lambda _: formula(w, "a+1"), range(2)))
    assert sorted(item["version"] for item in created) == [4,5]
    assert [row["action"] for row in w.sql("SELECT action FROM formula_events ORDER BY id")][:2] == ["create","clone"]
    assert w.sql("SELECT expr FROM formulas WHERE id=?", (first["id"],))[0]["expr"] == "a*r-t"


def test_formula_preview_and_persisted_payroll_match_to_the_cent(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    created = formula(w, "-1.125")
    ok(w.inputs(shift, formula=created["id"]))
    calc = ok(w.snapshot(shift),201)["shops"][0]["latestSnapshot"]["calculation"]
    preview = ok(expression(w, "-1.125"))
    assert calc["amountCents"] == preview["amountCents"] == -113
    assert calc["unroundedYuan"] == preview["unroundedYuan"]


def test_payroll_two_shops_each_deduct_ad_spend_and_total_136000_cents(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready(shops=["A","B"])
    assert ok(w.snapshot(shift),201)["totalSnapshotCents"] == 136000
    assert ok(w.call("m0", "GET", "/payroll/monthly?month=2026-12"))["totalWageCents"] == 136000
    assert w.wage_detail()["latestTotalCents"] == 136000


def test_payroll_each_shop_uses_its_own_rate_ad_spend_and_formula(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready(shops=["A","B"])
    f = formula(w, "上下班 * 提成比例 - 投流费 + 10")
    ok(w.inputs(shift, shop="B", rate=6000, ad=3000, formula=f["id"]))
    doc = ok(w.snapshot(shift),201)
    assert [item["latestSnapshot"]["calculation"]["amountCents"] for item in doc["shops"]] == [68000,58000]
    source = w.ready(actor="e1", legacy=True)
    entry = w.business(source, shift)
    ok(w.call("m0", "POST", f"/business-entries/{entry['id']}/review", {"action":"confirm","version":1,"reason":"代录核对"}))
    assert ok(w.snapshot(source),201)["totalSnapshotCents"] == 68000
    assert ok(w.snapshot(shift),201)["totalSnapshotCents"] == 123883


def test_payroll_retains_negative_shop_and_shift_wages(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready(start=110000, end=10000)
    assert ok(w.snapshot(shift),201)["totalSnapshotCents"] == -72000
    assert ok(w.call("m0", "GET", "/payroll/monthly?month=2026-12"))["totalWageCents"] == -72000


def test_payroll_blocks_snapshot_until_all_shops_business_and_parameters_are_ready(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.enter()
    assert_error(w.snapshot(shift), "PAYROLL_NOT_READY")
    for phase in ("start","end"):
        w.proof(shift, phase=phase)
    ok(w.review(shift))
    assert_error(w.snapshot(shift), "PAYROLL_NOT_READY")
    ok(w.inputs(shift))
    entry = w.business(shift)
    assert_error(w.snapshot(shift), "PAYROLL_NOT_READY")
    ok(w.call("m0", "POST", f"/business-entries/{entry['id']}/review", {"action":"confirm","version":1,"reason":"核对"}))
    ok(w.snapshot(shift),201)


def test_payroll_frozen_snapshot_survives_employee_shop_and_default_formula_changes(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    ok(w.snapshot(shift),201)
    before = w.sql("SELECT * FROM payroll_shop_snapshots")
    w.sql("UPDATE users SET rate_bp=9000 WHERE id='e0'")
    w.sql("UPDATE shops SET name='新店名' WHERE id='A'")
    w.sql("UPDATE payroll_settings SET ad_morning_cents=5000")
    formula(w, "123", setAsDefault=True)
    doc = w.payroll(shift)
    assert not doc["stale"] and doc["totalPreviewCents"] == 68000
    assert doc["shops"][0]["rateSource"] == "frozen_snapshot"
    assert before == w.sql("SELECT * FROM payroll_shop_snapshots")
    assert w.payroll(w.ready(actor="e1", legacy=True))["totalPreviewCents"] == 12300


def test_upstream_proof_or_business_change_marks_weekly_wage_display_stale(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    ok(w.snapshot(shift),201)
    ok(w.revise_proof(shift))
    display = ok(w.call("m0", "GET", f"/schedules/week?date={w.date}"))["items"][0]["wageDisplay"]
    assert display == {"bookingShopId":"A","amountCents":68000,"stale":True}
    assert w.payroll(shift)["stale"]


def test_adjustment_employee_name_snapshot_survives_later_rename(client, monkeypatch):
    w = M4World(client, monkeypatch)
    ok(w.adjustment(),201)
    w.sql("UPDATE users SET name='新姓名',username='新姓名',status='disabled' WHERE id='e0'")
    row = ok(w.call("m0","GET","/adjustments"))["items"][0]
    assert row["empNameSnapshot"] == "e0" and row["employeeName"] == "新姓名"
    assert w.wage_detail()["adjustments"][0]["empNameSnapshot"] == "e0"


def test_adjustment_voided_or_legacy_locked_records_reject_edits_and_repeat_void(client, monkeypatch):
    w = M4World(client, monkeypatch)
    for locked in (False, True):
        row = ok(w.adjustment(),201)["adjustment"]
        if locked:
            w.sql("UPDATE adjustments SET legacy_locked=1,is_historical=1 WHERE id=?",(row["id"],))
        else:
            row = ok(w.call("m0","POST",f"/adjustments/{row['id']}/void",{"version":1,"reason":"作废"}))["adjustment"]
        before = w.sql("SELECT * FROM adjustment_events")
        assert_error(w.change_adjustment(row,amountCents=123),"ADJUSTMENT_LOCKED")
        assert_error(w.call("m0","POST",f"/adjustments/{row['id']}/void",{"version":row["version"],"reason":"不能再次作废"}),"ADJUSTMENT_LOCKED")
        assert before == w.sql("SELECT * FROM adjustment_events")


def test_adjustments_automatically_update_monthly_payroll_totals_and_source_hash(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    ok(w.inputs(shift,rate=10000,ad=0))
    ok(w.snapshot(shift),201)
    bonus = ok(w.adjustment(20000),201)["adjustment"]
    ok(w.adjustment(5000,nature="deduction"),201)
    old = w.wage_detail()
    assert old["latestTotalCents"] == 115000
    assert ok(w.call("m0","GET","/payroll/monthly?month=2026-12"))["totalWageCents"] == 115000
    ok(w.change_adjustment(bonus,employeeId="e1",date="2027-01-01"))
    new = w.wage_detail()
    assert new["latestTotalCents"] == 95000 and new["sourceHash"] != old["sourceHash"]
    assert w.wage_detail("e1","2027-01")["latestTotalCents"] == 20000


def test_published_wage_statement_is_permanently_frozen(client, monkeypatch):
    w = M4World(client, monkeypatch)
    _, statement = original(w)
    before = w.sql("SELECT * FROM wage_statements WHERE id=?",(statement["id"],))
    for action in ("publish","cancel"):
        assert_error(w.call("m0","POST",f"/wages/statements/{statement['id']}/{action}",{"version":statement["version"],"reason":"已公布"}),"WAGE_ALREADY_PUBLISHED")
    ok(w.adjustment(),201)
    ok(w.confirm())
    assert before == w.sql("SELECT * FROM wage_statements WHERE id=?",(statement["id"],))


def test_wage_positive_statement_supports_partial_payments_and_single_payment_void(client, monkeypatch):
    w = M4World(client, monkeypatch)
    _, statement = original(w)
    first = ok(payment(w,statement,30000),201)["statement"]
    second = ok(payment(w,first,20000,"wechat"),201)["statement"]
    assert second["paidCents"] == 50000 and second["remainingCents"] == 50000
    identifier = first["payments"][0]["id"]
    statement = ok(w.call("m0","POST",f"/wages/statements/{second['id']}/payments/{identifier}/void",{"version":second["version"],"reason":"作废"}))["statement"]
    assert statement["paidCents"] == 20000 and statement["remainingCents"] == 80000
    assert_error(w.call("m0","POST",f"/wages/statements/{second['id']}/payments/{identifier}/void",{"version":statement["version"],"reason":"重复"}),"WAGE_PAYMENT_INVALID")
    for method in ("alipay","cash","other"):
        statement = ok(payment(w,statement,100,method),201)["statement"]
    assert statement["amountCents"] == 100000


def test_wage_payment_exceeding_statement_amount_is_rejected_atomically(client, monkeypatch):
    w = M4World(client, monkeypatch)
    _, statement = original(w)
    statement = ok(payment(w,statement,90000),201)["statement"]
    assert_error(payment(w,statement,10001),"WAGE_PAYMENT_EXCEEDED")
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: payment(w,statement,10000),range(2)))
    assert sorted(result.status_code for result in results) == [201,409]
    assert sum(row["amount_cents"] for row in w.sql("SELECT * FROM wage_payments WHERE voided_at IS NULL")) == 100000


def test_negative_difference_requires_recovery_and_forbids_forward_payment(client, monkeypatch):
    w = M4World(client, monkeypatch)
    original(w)
    ok(w.adjustment(20000,nature="deduction"),201)
    statement = w.publish(ok(w.confirm())["statement"])
    assert statement["amountCents"] == -20000 and statement["recoveryRequired"]
    assert w.wage_detail()["negativeRecoveryCents"] == -20000
    assert_error(payment(w,statement,1),"WAGE_PAYMENT_INVALID")


def test_wage_publication_writes_compatible_wages_and_passes_diagnostics(client, monkeypatch):
    from pathlib import Path
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[2] / "app" / "domain"))
    from app.domain import diagnostics
    w = M4World(client, monkeypatch)
    shift = w.ready()
    ok(w.snapshot(shift),201)
    statement = w.publish(ok(w.confirm())["statement"])
    ok(w.adjustment(),201)
    difference = w.publish(ok(w.confirm())["statement"])
    rows = w.sql("SELECT id,amount_cents FROM wages ORDER BY id")
    assert {row["id"]:row["amount_cents"] for row in rows} == {f"statement_{statement['id']}":68000,f"statement_{difference['id']}":10000}
    with closing(connect_db(w.path)) as conn:
        report = diagnostics.inspect(conn,{"id":"m0","role":"boss"},w.root)
    assert report["issueCount"] == 0, report


def test_employee_wages_exposes_only_own_published_monthly_totals(client, monkeypatch):
    w = M4World(client, monkeypatch)
    original(w)
    original(w,200000,"e1")
    ok(w.adjustment(20000,nature="deduction"),201)
    w.publish(ok(w.confirm())["statement"])
    ok(w.adjustment(),201)
    ok(w.confirm())
    for actor, amount in (("e0",80000),("e1",200000)):
        doc = ok(w.call(actor,"GET","/wages?month=2026-12"))
        assert doc["role"] == "employee" and len(doc["items"]) == 1
        assert set(doc["items"][0]) == {"month","totalAmountCents","lastPublishedAt"}
        assert doc["items"][0]["totalAmountCents"] == amount
        assert_error(w.call(actor,"GET","/wages/2026-12/employees/e1"),"FORBIDDEN",403)


def test_wage_confirmation_rejects_missing_stale_empty_or_unlinked_legacy_sources(client, monkeypatch):
    w = M4World(client, monkeypatch)
    assert_error(w.confirm(),"WAGE_NOT_READY")
    shift = w.ready()
    assert_error(w.confirm(),"WAGE_NOT_READY")
    ok(w.snapshot(shift),201)
    ok(w.revise_proof(shift))
    assert_error(w.confirm(),"WAGE_NOT_READY")
    w.sql("INSERT INTO wages(id,employee_id,month,amount_cents,details_json) VALUES('unlinked','e1','2026-12',100,'{}')")
    ok(w.adjustment(actor="e1"),201)
    assert_error(w.confirm("e1"),"WAGE_NOT_READY")
    assert not w.sql("SELECT * FROM wage_statements")


def test_wage_payments_reject_unpublished_statements_and_future_beijing_dates(client, monkeypatch):
    w = M4World(client, monkeypatch)
    adjustment = ok(w.adjustment(),201)["adjustment"]
    statement = ok(w.confirm())["statement"]
    assert_error(payment(w,statement,100),"WAGE_PAYMENT_INVALID")
    ok(w.change_adjustment(adjustment,amountCents=20000))
    assert_error(payment(w,statement,100),"WAGE_PAYMENT_INVALID")
    cancelled = ok(w.call("m0","POST",f"/wages/statements/{statement['id']}/cancel",{"version":1,"reason":"撤销"}))["statement"]
    assert_error(payment(w,cancelled,100),"WAGE_PAYMENT_INVALID")
    statement = w.publish(ok(w.confirm())["statement"])
    w.at("2026-12-03T00:01:00+08:00")
    assert_error(payment(w,statement,100,paidOn="2026-12-04"),"WAGE_PAYMENT_INVALID")
    ok(payment(w,statement,100,paidOn="2026-12-03"),201)


def test_concurrent_wage_confirmation_preserves_unique_pending_and_expected_versions(client, monkeypatch):
    w = M4World(client, monkeypatch)
    original(w)
    assert_error(w.confirm(),"WAGE_NO_DIFFERENCE")
    ok(w.adjustment(),201)
    doc = w.wage_detail()
    body = {"employeeId":"e0","month":"2026-12","sourceHash":doc["sourceHash"],"latestRevision":doc["latestRevision"],"reason":"并发"}
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda actor: w.call(actor,"POST","/wages/confirm",body),("m0","m1")))
    assert sorted(r.status_code for r in results) == [200,409]
    assert len(w.sql("SELECT * FROM wage_statements WHERE published_at IS NULL AND cancelled_at IS NULL")) == 1
    assert_error(w.call("m0","POST","/wages/confirm",body),"VERSION_CONFLICT")


def test_m4_mutation_retries_replay_once_and_reject_changed_intents(client, monkeypatch):
    w = M4World(client, monkeypatch)
    operations = []
    def run(method,path,body,status=200):
        key = uuid4().hex
        result = ok(w.call("m0",method,path,body,key),status)
        before = w.sql("SELECT * FROM audit_logs")
        assert ok(w.call("m0",method,path,body,key),status) == result
        assert before == w.sql("SELECT * FROM audit_logs")
        assert_error(w.call("m0",method,path,{**body,"reason":"不同意图"},key),"VERSION_CONFLICT")
        operations.append((method,path))
        return result
    shift = w.enter()
    for phase in ("start","end"):
        w.proof(shift,phase=phase)
    run("PUT",f"/shifts/{shift['id']}/reviews/shops/A",{"action":"confirm","version":0,"startCents":0,"endCents":100000,"proofVersions":{"start":1,"end":1},"reason":"核对"})
    entry = w.business(shift)
    run("POST",f"/business-entries/{entry['id']}/review",{"action":"confirm","version":1,"reason":"业务"})
    f = run("POST","/formulas",{"name":"重放","expr":"a*r-t","reason":"新增"},201)["formula"]
    run("POST",f"/formulas/{f['id']}/set-default",{"reason":"默认"})
    run("POST","/formulas/formula_v1/archive",{"reason":"归档"})
    run("PUT",f"/shifts/{shift['id']}/payroll/inputs",{"items":[{"shopId":"A","version":0,"rateBp":7000,"adCents":2000,"formulaId":f["id"]}],"reason":"参数"})
    doc = w.payroll(shift)
    run("POST",f"/shifts/{shift['id']}/payroll/snapshots",{"sourceHash":doc["sourceHash"],"latestRevision":0,"shopInputVersions":{"A":1},"reason":"冻结"},201)
    body = {"shopId":"A","employeeId":"e0","date":w.date,"type":"临时奖惩","nature":"bonus","amountCents":10000,"reason":"奖扣"}
    adj = run("POST","/adjustments",body,201)["adjustment"]
    run("PATCH",f"/adjustments/{adj['id']}",{**body,"version":1,"amountCents":20000})
    run("POST",f"/adjustments/{adj['id']}/void",{"version":2,"reason":"作废"})
    doc = w.wage_detail()
    statement = run("POST","/wages/confirm",{"employeeId":"e0","month":"2026-12","sourceHash":doc["sourceHash"],"latestRevision":0,"reason":"结算"})["statement"]
    statement = run("POST",f"/wages/statements/{statement['id']}/publish",{"version":1,"reason":"公布"})["statement"]
    statement = run("POST",f"/wages/statements/{statement['id']}/payments",{"version":2,"amountCents":100,"paidOn":w.date,"method":"bank","reason":"发放"},201)["statement"]
    run("POST",f"/wages/statements/{statement['id']}/payments/{statement['payments'][0]['id']}/void",{"version":3,"reason":"作废发放"})
    ok(w.adjustment(actor="e1"),201)
    other = ok(w.confirm("e1"))["statement"]
    run("POST",f"/wages/statements/{other['id']}/cancel",{"version":1,"reason":"撤销"})
    assert len(operations) == 15
    before = w.sql("SELECT * FROM idempotency_keys")
    ok(expression(w,"1+1"))
    assert before == w.sql("SELECT * FROM idempotency_keys")


def test_payroll_snapshot_guards_source_hash_input_versions_and_cancelled_shifts(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    old = w.payroll(shift)
    ok(w.inputs(shift,rate=6000))
    assert_error(w.call("m0","POST",f"/shifts/{shift['id']}/payroll/snapshots",{"sourceHash":old["sourceHash"],"latestRevision":0,"shopInputVersions":{"A":0},"reason":"过期"}),"VERSION_CONFLICT")
    ok(w.snapshot(shift),201)
    assert_error(w.snapshot(shift),"PAYROLL_CONFLICT")
    w.sql("UPDATE schedules SET status='cancelled' WHERE id=?",(shift["id"],))
    assert_error(w.snapshot(shift),"PAYROLL_CONFLICT")
    assert len(w.sql("SELECT * FROM payroll_shop_snapshots")) == 1


def test_payroll_new_revision_appends_all_shops_and_updates_latest_flags_atomically(client, monkeypatch):
    import sqlite3
    w = M4World(client, monkeypatch)
    shift = w.ready(shops=["A","B"])
    ok(w.snapshot(shift),201)
    before = w.sql("SELECT * FROM payroll_shop_snapshots ORDER BY id")
    ok(w.inputs(shift,rate=6000))
    w.sql("CREATE TRIGGER test_fail_second_shop BEFORE INSERT ON payroll_shop_snapshots WHEN NEW.revision=2 AND NEW.shop_id='B' BEGIN SELECT RAISE(ABORT,'test rollback'); END")
    with pytest.raises(sqlite3.IntegrityError):
        w.snapshot(shift)
    assert before == w.sql("SELECT * FROM payroll_shop_snapshots ORDER BY id")
    w.sql("DROP TRIGGER test_fail_second_shop")
    ok(w.snapshot(shift),201)
    after = w.sql("SELECT * FROM payroll_shop_snapshots ORDER BY id")
    assert [{**row,"is_latest":0} for row in before] == after[:2]
    assert [row["is_latest"] for row in after] == [0,0,1,1]


def test_monthly_wages_preserve_overnight_month_and_disabled_employee_history(client, monkeypatch):
    w = M4World(client, monkeypatch)
    w.at("2026-12-31T23:05:00+08:00")
    shift = w.ready(date="2026-12-31",slot="overnight")
    ok(w.snapshot(shift),201)
    w.publish(ok(w.confirm())["statement"])
    ok(w.adjustment(3000,date="2027-01-01"),201)
    w.publish(ok(w.confirm(month="2027-01"))["statement"])
    w.sql("UPDATE users SET status='disabled' WHERE id='e0'")
    assert ok(w.call("m0","GET","/payroll/monthly?month=2026-12"))["totalWageCents"] == 68000
    assert w.wage_detail()["publishedTotalCents"] == 68000
    assert w.wage_detail(month="2027-01")["publishedTotalCents"] == 3000
    assert_error(w.call("e0","GET","/wages"),"ACCOUNT_NOT_APPROVED",403)
