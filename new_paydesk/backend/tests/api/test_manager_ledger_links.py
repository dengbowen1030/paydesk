"""Real HTTP flow from manager review through linked ledgers, payroll and profit."""
import json
from uuid import uuid4

import pytest

from m2_helpers import assert_error
from m4_helpers import M4World


@pytest.fixture
def world(client, monkeypatch):
    return M4World(client, monkeypatch, employees=3)


def daily_body(w, **overrides):
    return {
        "shopId": "A", "date": w.date, "revenueCents": 100000, "adSpendCents": 5000, "shareCents": 999999,
        "transferCents": 5000, "refundCents": 2000, "costCents": 10000, "refundManual": True,
        "transferManual": True, "reason": "登记日账", **overrides,
    }


def create(w, **values):
    response = w.call("m0", "POST", "/daily-ledgers", daily_body(w, **values))
    assert response.status_code == 201, response.text
    return response.json()["ledger"]


def daily(w, shop="A", day=None):
    date = day or w.date
    response = w.call("m0", "GET", f"/daily-ledgers?dateFrom={date}&dateTo={date}&shopId={shop}")
    assert response.status_code == 200, response.text
    return response.json()


def report(w, shop="A", annual=False):
    path = "/profit-reports?year=2026"
    if not annual:
        path += "&month=2026-12"
    if shop:
        path += "&shopId=" + shop
    response = w.call("m0", "GET", path)
    assert response.status_code == 200, response.text
    return response.json()


def review(w, entry, action="confirm"):
    result = w.call("m0", "POST", f"/business-entries/{entry['id']}/review", {
        "action": action, "version": entry["version"], "reason": "核对业务凭证",
    })
    assert result.status_code == 200, result.text
    return result.json()["entry"]


def freeze(w, shift):
    result = w.snapshot(shift)
    assert result.status_code == 201, result.text
    return {unit["shopId"]: unit["latestSnapshot"]["calculation"]["amountCents"] for unit in result.json()["shops"]}


def amounts(row):
    return row["transferCents"], row["refundCents"], row["costCents"]


def references(row):
    return row["referenceTransferCents"], row["referenceRefundCents"], row["referenceCostCents"]


def test_three_confirmed_modules_link_to_daily_and_profit_without_using_other_modules(world):
    w = world
    shift = w.ready()
    for kind in ("transfer", "refund", "refund", "cost", "usedDeposit", "deposit", "afterSales"):
        review(w, w.business(shift, kind=kind))
    pending = w.business(shift, kind="transfer")
    missing = daily(w)["missingDays"][0]
    assert missing["state"] == "not_recorded"
    assert references(missing) == (3025, 6050, 3025)
    row = create(w, linkedBusiness=True)
    assert row["linkedBusiness"] and not row["refundManual"] and not row["transferManual"]
    assert amounts(row) == references(row) == references(missing)
    assert row["revenueCents"] == 100000 and row["adSpendCents"] == 5000 and row["shareCents"] == 999999
    assert (row["actualRevenueCents"], row["grossProfitCents"], row["ledgerProfitCents"]) == (96975, 93950, 88950)
    review(w, pending, "reject")
    assert amounts(daily(w)["items"][0]) == amounts(row)
    period = report(w)["periods"][1]
    assert amounts(period) == amounts(row)
    assert period["ledgerProfitCents"] == 88950 and period["netProfitCents"] is None
    assert_error(w.snapshot(shift), "PAYROLL_NOT_READY")
    assert_error(w.call("e0", "GET", "/profit-reports?year=2026&month=2026-12"), "FORBIDDEN", 403)


def test_linked_business_correction_reapproval_void_and_restore_are_live(world):
    w = world
    shift = w.ready()
    row = create(w, linkedBusiness=True)
    assert amounts(row) == (0, 0, 0)
    entry = review(w, w.business(shift, kind="cost"))
    assert amounts(daily(w)["items"][0]) == (0, 0, 3025)
    first_pay = freeze(w, shift)["A"]
    assert report(w)["periods"][1]["netProfitCents"] == 95000 - 3025 - first_pay
    revision = w.business_body(shift, shift, entry["fileIds"][0], version=entry["version"],
                               reason="以更正后凭证为准", kind="cost", amount=4501)
    response = w.call("e0", "PUT", f"/business-entries/{entry['id']}", revision)
    assert response.status_code == 200, response.text
    assert amounts(daily(w)["items"][0]) == (0, 0, 0)
    stale = report(w)
    assert stale["periods"][1]["netProfitCents"] is None
    assert stale["employees"][0]["pending"] == 1 and stale["employees"][0]["totalCents"] is None
    assert stale["shifts"][0]["pending"] == 1 and stale["shifts"][0]["totalCents"] is None
    confirmed = review(w, response.json()["entry"])
    current = daily(w)["items"][0]
    assert amounts(current) == (0, 0, 4501)
    assert current["version"] == 1 and len(current["history"]) == 1
    assert current["history"][0]["after"]["costCents"] == 0
    next_pay = freeze(w, shift)["A"]
    assert report(w)["periods"][1]["netProfitCents"] == 95000 - 4501 - next_pay
    path = "/daily-ledgers/" + row["id"]
    voided = w.call("m0", "POST", path + "/void", {"version": 1, "reason": "暂作废"})
    assert voided.status_code == 200, voided.text
    missing = daily(w)
    assert not missing["items"] and missing["missingDays"][0]["state"] == "voided"
    assert references(missing["missingDays"][0]) == (0, 0, 4501)
    period = report(w)["periods"][1]
    assert period["netProfitCents"] is None and period["costCents"] == period["revenueCents"] == 0
    review(w, confirmed, "reset")
    restored = w.call("m0", "POST", path + "/restore", {"version": 2, "reason": "恢复关联日账"})
    assert restored.status_code == 200, restored.text
    assert restored.json()["ledger"]["linkedBusiness"]
    assert amounts(restored.json()["ledger"]) == (0, 0, 0)


def test_manual_inputs_remain_independent_and_omitting_link_option_preserves_mode(world):
    w = world
    shift = w.ready()
    manual = create(w)
    path = "/daily-ledgers/" + manual["id"]
    for kind in ("refund", "transfer", "cost"):
        review(w, w.business(shift, kind=kind))
    current = daily(w)["items"][0]
    assert current["refundManual"] and current["transferManual"] and not current["linkedBusiness"]
    assert amounts(current) == amounts(manual) == (5000, 2000, 10000)
    assert references(current) == (3025, 3025, 3025)
    assert amounts(report(w)["periods"][1]) == amounts(current)
    linked = w.call("m0", "PATCH", path, daily_body(w, version=1, linkedBusiness=True))
    assert linked.status_code == 200 and amounts(linked.json()["ledger"]) == references(current)
    retained = w.call("m0", "PATCH", path, daily_body(w, version=2, revenueCents=123456))
    assert retained.status_code == 200 and retained.json()["ledger"]["linkedBusiness"]
    assert amounts(retained.json()["ledger"]) == references(current)
    assert_error(w.call("m0", "PATCH", path, daily_body(w, version=2, linkedBusiness=False)), "VERSION_CONFLICT")
    detached = w.call("m0", "PATCH", path, daily_body(w, version=3, linkedBusiness=False))
    assert detached.status_code == 200 and not detached.json()["ledger"]["linkedBusiness"]
    review(w, w.business(shift, kind="cost"))
    assert amounts(daily(w)["items"][0]) == amounts(manual)
    assert references(daily(w)["items"][0]) == (3025, 3025, 6050)


def test_historical_daily_is_never_replaced_by_review_links(world):
    w = world
    data = {"version": 5, "settings": {}, "shops": [{"id": "old-A", "name": "旧店"}], "employees": [], "shifts": [],
            "daily": [{"id": "old-day", "shopId": "old-A", "date": w.date, "liushui": 1000, "transfer": 50,
                       "refund": 20, "cost": 100, "adSpend": 50, "fencheng": 9999}]}
    raw = json.dumps(data, ensure_ascii=False).encode()
    preview = w.client.post("/api/v1/imports/preview", files={"file": ("原始日账.json", raw, "application/json")},
                            headers={**w.headers["m0"], "X-Request-Id": uuid4().hex})
    assert preview.status_code == 200, preview.text
    batch = preview.json()["batch"]
    response = w.call("m0", "POST", f"/imports/{batch['id']}/commit", {
        "version": batch["version"], "shops": [{"legacyId": "old-A", "targetId": "A"}],
        "employees": [], "reason": "核对历史日账",
    })
    assert response.status_code == 200, response.text
    shift = w.ready()
    review(w, w.business(shift, kind="cost"))
    item = daily(w)["items"][0]
    assert item["isHistorical"] and item["sourceRecordId"] and not item["linkedBusiness"]
    assert item["referenceCostCents"] == 3025 and amounts(item) == (5000, 2000, 10000)
    result = w.call("m0", "PATCH", f"/daily-ledgers/{item['id']}", daily_body(w, linkedBusiness=True, version=item["version"]))
    assert_error(result, "LEGACY_LOCKED")
    assert daily(w)["items"][0] == item
    report_row = report(w)
    assert report_row["totals"]["legacyCalculatedNetCents"] == 88000
    assert report_row["periods"][1]["costCents"] == 10000


def test_target_day_shop_and_wage_breakdowns_follow_frozen_shop_amounts_once(world):
    w = world
    target = w.ready(shops=["A", "B"])
    w.at("2026-12-02T13:10:00+08:00")
    later = w.ready(actor="e2", slot="afternoon", start=0, end=50000)
    w.at("2026-12-03T06:10:00+08:00")
    source = w.ready(actor="e1", date="2026-12-03", shops=["A", "B"])
    entered = w.business(source, target, shop="B", kind="transfer")
    correction = w.business_body(source, target, entered["fileIds"][0], shop="B", kind="transfer",
                                 version=entered["version"], reason="更正到账时间")
    correction["occurredAt"] = "2026-12-03T06:09:00+08:00"
    corrected = w.call("e1", "PUT", f"/business-entries/{entered['id']}", correction)
    assert corrected.status_code == 200, corrected.text
    review(w, corrected.json()["entry"])
    for shift in (target, source):
        for shop in ("A", "B"):
            row = create(w, shopId=shop, date=shift["date"], linkedBusiness=True)
            expected = 3025 if shop == "B" and shift["id"] == target["id"] else 0
            assert amounts(row) == (expected, 0, 0)
    target_pay = freeze(w, target)
    later_pay = freeze(w, later)
    source_pay = freeze(w, source)
    assert target_pay["B"] > target_pay["A"] == source_pay["A"] == source_pay["B"]
    assert w.adjustment(amount=2001).status_code == 201
    deduction = w.adjustment(actor="e1", date=source["date"], amount=1001, nature="deduction")
    assert deduction.status_code == 201, deduction.text
    all_shops = report(w, None)
    by_employee = {row["key"]: row for row in all_shops["employees"]}
    by_shift = {row["key"]: row for row in all_shops["shifts"]}
    assert by_employee["e0"]["shifts"] == by_employee["e1"]["shifts"] == 1
    assert by_employee["e0"]["totalCents"] == sum(target_pay.values()) + 2001
    assert by_employee["e1"]["totalCents"] == sum(source_pay.values()) - 1001
    assert by_employee["e2"]["totalCents"] == later_pay["A"]
    assert sum(row["totalCents"] for row in by_employee.values()) == all_shops["totals"]["wagesCents"]
    assert by_shift["morning"]["shifts"] == 2 and by_shift["afternoon"]["shifts"] == 1
    assert by_shift["morning"]["totalCents"] == sum(target_pay.values()) + sum(source_pay.values())
    assert by_shift["afternoon"]["totalCents"] == later_pay["A"]
    only_b = report(w, "B")
    assert {row["key"]: row["totalCents"] for row in only_b["employees"]} == {
        "e0": target_pay["B"], "e1": source_pay["B"],
    }
    assert only_b["handoff"]["transferCents"] == 3025
    assert only_b["handoff"]["refundCents"] == 0
    assert all(len(row["shopNames"]) == 1 for row in only_b["employees"])
    assert all(row["adCents"] is not None for row in only_b["shifts"])
    assert sum(row["adCents"] for row in only_b["shifts"]) == sum(row["adCents"] for row in only_b["employees"])
    assert only_b["periods"][1]["transferCents"] == 3025 and only_b["periods"][2]["transferCents"] == 0
    assert only_b["periods"][1]["netProfitCents"] == 95000 + 3025 - target_pay["B"]
    assert report(w, "B", annual=True)["totals"]["wagesCents"] == only_b["totals"]["wagesCents"]
    item = deduction.json()["adjustment"]
    assert w.call("m0", "POST", f"/adjustments/{item['id']}/void", {"version": item["version"], "reason": "取消扣款"}).status_code == 200
    updated = report(w, None)
    assert updated["totals"]["wagesCents"] == all_shops["totals"]["wagesCents"] + 1001
    assert next(row for row in updated["employees"] if row["key"] == "e1")["deductionCents"] == 0
