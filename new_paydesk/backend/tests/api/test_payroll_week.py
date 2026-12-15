"""Manager confirms an employee's whole week using the original shop snapshots."""
from concurrent.futures import ThreadPoolExecutor
import json

from m2_helpers import assert_error
from m4_helpers import M4World


MONDAY = "2026-11-30"
OVERVIEW = f"/payroll/week?weekStart={MONDAY}"
CONFIRM = "/payroll/week/confirm"


def week(w):
    response = w.call("m0", "GET", OVERVIEW)
    assert response.status_code == 200, response.text
    assert response.json()["weekStart"] == MONDAY
    return response.json()


def request_for(w, employee="e0"):
    return {
        "weekStart": MONDAY, "employeeId": employee, "reason": "按员工确认整周",
        "items": [
            {"shiftId": item["shift"]["id"], "sourceHash": item["sourceHash"],
             "latestRevision": item["latestRevision"], "shopInputVersions": item["shopInputVersions"]}
            for item in week(w)["items"] if item["shift"]["employeeId"] == employee
        ],
    }


def test_week_preserves_valid_snapshots_and_only_replaces_stale_shifts(client, monkeypatch):
    w = M4World(client, monkeypatch)
    first = w.ready(shops=["A", "B"])
    other = w.ready(actor="e1", shops=["C"])
    w.at("2026-12-03T06:10:00+08:00")
    second = w.ready(shops=["C"], date="2026-12-03", start=110000, end=10000)
    w.schedule(date="2026-12-07")
    assert w.snapshot(first).status_code == 201
    data = week(w)
    assert [item["shift"]["id"] for item in data["items"]] == [first["id"], other["id"], second["id"]]
    row = data["items"][0]
    assert row["performanceCents"] == 200000 and row["adCents"] == 4000
    assert row["shopAmounts"] == {"A": 68000, "B": 68000}
    assert row["reviewComplete"] and row["shopInputVersions"] == {"A": 0, "B": 0}
    assert data["history"] == []
    body = request_for(w)
    response = w.call("m0", "POST", CONFIRM, body, "confirm-whole-week")
    assert response.status_code == 200, response.text
    receipt = response.json()
    assert receipt["actorName"] == "m0" and receipt["totalCents"] == 64000
    assert receipt["items"] == [
        {"shiftId": first["id"], "date": first["date"], "slot": "morning",
         "shopNames": ["店A", "店B"], "amountCents": 136000, "revision": 1},
        {"shiftId": second["id"], "date": second["date"], "slot": "morning",
         "shopNames": ["店C"], "amountCents": -72000, "revision": 1},
    ]
    assert w.call("m0", "POST", CONFIRM, body, "confirm-whole-week").json() == receipt
    assert_error(w.call("m0", "POST", CONFIRM, body), "VERSION_CONFLICT")
    assert_error(w.call("m0", "POST", CONFIRM, request_for(w)), "PAYROLL_CONFLICT")
    assert week(w)["history"] == [receipt]
    assert not w.payroll(other)["hasSnapshot"]
    assert w.wage_detail()["latestTotalCents"] == 64000

    assert w.inputs(first, ad=3000).status_code == 200
    revised = w.call("m0", "POST", CONFIRM, request_for(w)).json()
    assert revised["totalCents"] == 63000
    assert [item["revision"] for item in revised["items"]] == [2, 1]
    assert week(w)["history"] == [revised, receipt]
    assert w.wage_detail()["latestTotalCents"] == 63000
    audit = w.sql("SELECT * FROM audit_logs WHERE action='payroll.week.confirm' ORDER BY id")
    assert len(audit) == 2 and audit[1]["target_id"] == MONDAY + "/e0"
    before = json.loads(audit[1]["before_json"])["snapshots"]
    assert sum(row["calculation"]["amountCents"] for row in before) == 64000
    assert json.loads(audit[1]["after_json"]) == revised


def test_week_rejects_partial_roster_and_stale_versions(client, monkeypatch):
    w = M4World(client, monkeypatch)
    first = w.ready()
    body = request_for(w)
    assert w.inputs(first, ad=3000).status_code == 200
    assert_error(w.call("m0", "POST", CONFIRM, body), "VERSION_CONFLICT")
    current = request_for(w)
    for changed in ({"latestRevision": 1}, {"shopInputVersions": {}}, {"sourceHash": "a" * 64}):
        wrong = {**current, "items": [{**current["items"][0], **changed}]}
        assert_error(w.call("m0", "POST", CONFIRM, wrong), "VERSION_CONFLICT")
    w.schedule(shops=["B"], date="2026-12-06")
    assert_error(w.call("m0", "POST", CONFIRM, current), "VERSION_CONFLICT")
    assert_error(w.call("m0", "POST", CONFIRM, request_for(w)), "PAYROLL_NOT_READY")
    assert not w.payroll(first)["hasSnapshot"] and not week(w)["history"]


def test_week_distinguishes_review_and_configuration_and_keeps_custom_formula(client, monkeypatch):
    w = M4World(client, monkeypatch)
    first = w.ready()
    refund = w.business(first)
    assert not week(w)["items"][0]["reviewComplete"]
    assert_error(w.call("m0", "POST", CONFIRM, request_for(w)), "PAYROLL_NOT_READY")
    assert w.call("m0", "POST", f"/business-entries/{refund['id']}/review",
                  {"action": "confirm", "version": 1, "reason": "核对退款"}).status_code == 200
    row = week(w)["items"][0]
    assert row["performanceCents"] == 96975 and row["totalPreviewCents"] == 65883
    w.sql("UPDATE payroll_settings SET ad_morning_cents=NULL")
    row = week(w)["items"][0]
    assert row["reviewComplete"] and not row["readyForSnapshot"]
    assert_error(w.call("m0", "POST", CONFIRM, request_for(w)), "PAYROLL_NOT_READY")
    custom = w.call("m0", "POST", "/formulas", {"name": "定额", "expr": "-1.125", "reason": "验证舍入"})
    assert w.inputs(first, formula=custom.json()["formula"]["id"]).status_code == 200
    row = week(w)["items"][0]
    assert row["performanceCents"] is None and row["adCents"] is None
    assert w.call("m0", "POST", CONFIRM, request_for(w)).json()["totalCents"] == -113


def test_week_aggregate_overflow_rolls_back_all_shifts(client, monkeypatch):
    w = M4World(client, monkeypatch)
    w.ready(start=0, end=7000000000000000)
    w.at("2026-12-03T06:10:00+08:00")
    w.ready(date="2026-12-03", start=0, end=7000000000000000)
    assert_error(w.call("m0", "POST", CONFIRM, request_for(w)), "VALIDATION_ERROR", 422)
    assert not w.sql("SELECT * FROM payroll_shop_snapshots")
    assert not w.sql("SELECT * FROM audit_logs WHERE action='payroll.week.confirm'")
    assert not week(w)["history"]


def test_unsafe_optional_performance_does_not_block_valid_pay(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready(shops=["A", "B"], start=0, end=4503599627370496)
    row = week(w)["items"][0]
    assert row["performanceCents"] is None and row["adCents"] == 4000
    amount = w.payroll(shift)["totalPreviewCents"]
    assert row["totalPreviewCents"] == amount
    assert w.call("m0", "POST", CONFIRM, request_for(w)).json()["totalCents"] == amount


def test_two_managers_confirm_cross_month_week_once(client, monkeypatch):
    w = M4World(client, monkeypatch)
    w.at("2026-11-30T06:10:00+08:00")
    w.ready(date=MONDAY)
    w.at("2026-12-02T06:10:00+08:00")
    w.ready()
    body = request_for(w)
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda actor: w.call(actor, "POST", CONFIRM, body), ["m0", "m1"]))
    assert sorted(response.status_code for response in responses) == [200, 409]
    assert_error(next(r for r in responses if r.status_code == 409), "VERSION_CONFLICT")
    assert len(week(w)["history"]) == 1
    assert len(w.sql("SELECT * FROM payroll_shop_snapshots")) == 2
    assert w.wage_detail(month="2026-11")["latestTotalCents"] == 68000
    assert w.wage_detail(month="2026-12")["latestTotalCents"] == 68000


def test_week_requires_manager_monday_and_distinct_shifts(client, monkeypatch):
    w = M4World(client, monkeypatch)
    w.ready()
    body = request_for(w)
    assert_error(w.call("e0", "GET", OVERVIEW), "FORBIDDEN", 403)
    assert_error(w.call("e0", "POST", CONFIRM, body), "FORBIDDEN", 403)
    assert_error(w.call("m0", "GET", "/payroll/week?weekStart=2026-12-06"), "VALIDATION_ERROR", 422)
    for changed in ({"weekStart": "2026-12-06"}, {"items": body["items"] * 2}, {"items": []}):
        assert_error(w.call("m0", "POST", CONFIRM, {**body, **changed}), "VALIDATION_ERROR", 422)
