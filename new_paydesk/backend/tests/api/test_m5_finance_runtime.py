"""Focused M5 finance tests: exact cents, identity/version, coverage and per-shop wages."""
import json
from contextlib import closing
from uuid import uuid4

import pytest

from app.services import m3_common
from app.core.db import connect_db
from app.core.locks import write_lock, write_tx
from m2_helpers import M2World, assert_error
from m4_helpers import M4World


def daily_body(shop="A", day="2026-11-01", **changes):
    return {"shopId": shop, "date": day, "revenueCents": 100000, "transferCents": 5000,
            "refundCents": 2000, "costCents": 10000, "adSpendCents": 5000, "shareCents": 999999,
            "refundManual": True, "transferManual": False, "note": "测试日账", "reason": "录入经营流水", **changes}


def create_daily(world, **changes):
    response = world.call("m0", "POST", "/daily-ledgers", daily_body(**changes))
    assert response.status_code == 201, response.text
    return response.json()["ledger"]


def test_daily_exact_formula_duplicate_intent_and_soft_restore(client):
    world = M2World(client, employees=1)
    key = uuid4().hex
    first = world.call("m0", "POST", "/daily-ledgers", daily_body(), key)
    assert first.status_code == 201, first.text
    row = first.json()["ledger"]
    assert (row["actualRevenueCents"], row["grossProfitCents"], row["ledgerProfitCents"]) == (103000, 93000, 88000)
    assert world.call("m0", "POST", "/daily-ledgers", daily_body(), key).json() == first.json()
    assert len(world.sql("SELECT * FROM finance_daily")) == 1
    assert len(world.sql("SELECT * FROM finance_events")) == 1
    assert_error(world.call("m0", "POST", "/daily-ledgers", daily_body(revenueCents=200000), key), "VERSION_CONFLICT")
    assert_error(world.call("m0", "POST", "/daily-ledgers", daily_body()), "FINANCE_CONFLICT")
    updated = world.call("m0", "PATCH", f"/daily-ledgers/{row['id']}", {**daily_body(revenueCents=200000), "version": 1})
    assert updated.status_code == 200, updated.text
    assert updated.json()["ledger"]["version"] == 2
    assert_error(world.call("m0", "POST", f"/daily-ledgers/{row['id']}/void", {"version": 1, "reason": "作废"}), "VERSION_CONFLICT")
    voided = world.call("m0", "POST", f"/daily-ledgers/{row['id']}/void", {"version": 2, "reason": "作废"})
    assert voided.status_code == 200 and voided.json()["ledger"]["voided"]
    result = world.call("m0", "GET", "/daily-ledgers?dateFrom=2026-11-01&dateTo=2026-11-01&shopId=A").json()
    assert not result["items"] and result["missingDays"][0]["state"] == "voided"
    assert_error(world.call("m0", "POST", "/daily-ledgers", daily_body()), "FINANCE_CONFLICT")
    restored = world.call("m0", "POST", f"/daily-ledgers/{row['id']}/restore", {"version": 3, "reason": "恢复"})
    assert restored.status_code == 200 and restored.json()["ledger"]["version"] == 4
    assert len(restored.json()["ledger"]["history"]) == 4


def test_missing_is_distinct_from_recorded_zero_and_range_validation(client):
    world = M2World(client, employees=0)
    create_daily(world, revenueCents=0, transferCents=0, refundCents=0, costCents=0, adSpendCents=0, shareCents=0)
    response = world.call("m0", "GET", "/daily-ledgers?dateFrom=2026-11-01&dateTo=2026-11-02&shopId=A")
    assert response.status_code == 200, response.text
    assert response.json()["items"][0]["ledgerProfitCents"] == 0
    assert [x["date"] for x in response.json()["missingDays"]] == ["2026-11-02"]
    report = world.call("m0", "GET", "/profit-reports?year=2026&month=2026-11&shopId=A").json()
    assert report["totals"]["recordedDays"] == 1
    assert report["totals"]["missingDays"] == 29
    assert report["totals"]["netProfitCents"] is None
    assert report["periods"][0]["netProfitCents"] == 0
    assert report["periods"][1]["netProfitCents"] is None
    assert_error(world.call("m0", "GET", "/daily-ledgers?dateFrom=2026-11-02&dateTo=2026-11-01"), "VALIDATION_ERROR", 422)
    assert_error(world.call("m0", "GET", "/profit-reports?year=2026&month=2025-11"), "VALIDATION_ERROR", 422)


def test_current_month_uses_elapsed_days_and_future_month_stays_unknown(client, monkeypatch):
    monkeypatch.setattr(m3_common, "today_beijing", lambda: "2026-11-02")
    world = M2World(client, employees=0)
    create_daily(world, day="2026-11-01")
    create_daily(world, day="2026-11-02")
    report = world.call("m0", "GET", "/profit-reports?year=2026&month=2026-11&shopId=A").json()
    assert report["totals"]["netProfitCents"] == 176000
    assert report["totals"]["recordedDays"] == 2 and report["totals"]["missingDays"] == 0
    assert report["periods"][2]["netProfitCents"] is None
    assert any("2026-11-02" in item["message"] for item in report["warnings"])
    future = world.call("m0", "GET", "/profit-reports?year=2026&month=2026-12&shopId=A").json()
    assert future["totals"]["netProfitCents"] is None
    assert future["totals"]["recordedDays"] == 0 and future["totals"]["missingDays"] == 0


def test_expenses_month_fees_version_history_and_void(client):
    world = M2World(client, employees=0)
    body = {"shopId": "A", "date": "2026-11-01", "nature": "expense", "type": "房租", "amountCents": 3000, "note": "", "reason": "录入"}
    created = world.call("m0", "POST", "/expenses", body)
    assert created.status_code == 201, created.text
    item = created.json()["expense"]
    changed = world.call("m0", "PATCH", f"/expenses/{item['id']}", {**body, "nature": "income", "version": 1})
    assert changed.status_code == 200
    listed = world.call("m0", "GET", "/expenses?month=2026-11&shopId=A").json()
    assert listed["incomeCents"] == 3000 and listed["expenseCents"] == 0
    assert_error(world.call("m0", "POST", f"/expenses/{item['id']}/void", {"version": 1, "reason": "重复"}), "VERSION_CONFLICT")
    assert world.call("m0", "POST", f"/expenses/{item['id']}/void", {"version": 2, "reason": "取消"}).status_code == 200
    listed = world.call("m0", "GET", "/expenses?includeVoided=true").json()
    assert listed["incomeCents"] == 0 and len(listed["items"][0]["history"]) == 3
    assert world.call("m0", "GET", "/month-fees?month=2026-11&shopId=A").json()["items"][0]["version"] == 0
    path = "/month-fees/A/2026-11"
    body = {"version": 0, "amountCents": 12345, "reason": "本月抽成"}
    key = uuid4().hex
    assert world.call("m0", "PUT", path, body, key).status_code == 200
    assert world.call("m0", "PUT", path, body, key).status_code == 200
    assert_error(world.call("m0", "PUT", path, body), "VERSION_CONFLICT")
    assert world.call("m0", "GET", "/month-fees?month=2026-11").json()["totalCents"] == 12345
    assert len(world.sql("SELECT * FROM finance_fee_events")) == 1


def fill_zero_days(world, month="2026-12", shops=("A", "B", "C")):
    for shop in shops:
        for day in range(1, 32):
            world.sql("INSERT OR IGNORE INTO finance_daily(shop_id,date,amounts_json,note,updated_at) VALUES(?,?,?,'',?)",
                      (shop, f"{month}-{day:02d}", json.dumps({key: 0 for key in ("revenue", "transfer", "refund", "cost", "adSpend", "referenceShare")}), world.now))


def test_profit_deducts_each_shop_wage_once_not_payment_and_warns_stale(client, monkeypatch):
    world = M4World(client, monkeypatch, employees=1)
    shift = world.ready(shops=["A", "B"])
    assert world.snapshot(shift).status_code == 201
    assert world.adjustment(10000).status_code == 201
    create_daily(world, day="2026-12-02")
    fill_zero_days(world)
    world.at("2027-01-01T06:10:00+08:00")
    for nature, amount in (("expense", 3000), ("income", 1000)):
        assert world.call("m0", "POST", "/expenses", {"shopId": "A", "date": "2026-12-02", "nature": nature, "type": "其他", "amountCents": amount, "reason": "录入"}).status_code == 201
    assert world.call("m0", "PUT", "/month-fees/A/2026-12", {"amountCents": 2000, "version": 0, "reason": "抽成"}).status_code == 200
    report_a = world.call("m0", "GET", "/profit-reports?year=2026&month=2026-12&shopId=A")
    assert report_a.status_code == 200, report_a.text
    a = report_a.json()["totals"]
    assert a["wagesCents"] == 78000
    assert a["netProfitCents"] == 6000
    all_result = world.call("m0", "GET", "/profit-reports?year=2026&month=2026-12").json()
    assert all_result["totals"]["wagesCents"] == 146000
    assert all_result["totals"]["netProfitCents"] == -62000
    assert sum(row["netProfitCents"] for row in all_result["shops"]) == -62000
    # An unrelated old payment/projection cannot replace earned wages in profit.
    world.sql("INSERT INTO wages(id,employee_id,month,amount_cents,details_json) VALUES('old-payment','e0','2026-12',1,'{}')")
    assert world.call("m0", "GET", "/profit-reports?year=2026&month=2026-12").json()["totals"]["wagesCents"] == 146000
    assert world.revise_proof(shift).status_code == 200
    stale = world.call("m0", "GET", "/profit-reports?year=2026&month=2026-12&shopId=A").json()
    assert stale["totals"]["netProfitCents"] is None
    assert any(w["code"] == "WAGE_NOT_READY" for w in stale["warnings"])
    year = world.call("m0", "GET", "/profit-reports?year=2026&shopId=A").json()
    assert len(year["periods"]) == 12 and year["periods"][11]["wagesCents"] == 78000


def test_confirmed_reference_uses_target_handover_and_does_not_overwrite_input(client, monkeypatch):
    world = M4World(client, monkeypatch, employees=1)
    shift = world.ready()
    entry = world.business(shift)
    assert world.call("m0", "POST", f"/business-entries/{entry['id']}/review", {"action": "confirm", "version": 1, "reason": "核对"}).status_code == 200
    world.sql("UPDATE business_entries SET occurred_at='2026-12-03T00:05:00+08:00' WHERE id=?", (entry["id"],))
    row = create_daily(world, day="2026-12-02", refundCents=2000)
    assert row["referenceRefundCents"] == 3025
    assert row["refundCents"] == 2000 and row["refundManual"]


def test_unsafe_aggregate_rolls_back_creation(client):
    world = M2World(client, employees=0)
    response = world.call("m0", "POST", "/daily-ledgers", daily_body(revenueCents=9007199254740991, transferCents=1, refundCents=0))
    assert_error(response, "VALIDATION_ERROR", 422)
    assert not world.sql("SELECT * FROM finance_daily")
    assert not world.sql("SELECT * FROM finance_events")


def test_portal_embedded_other_amounts_survive_edit_before_explicit_migration(client):
    world = M2World(client, employees=0)
    row = create_daily(world)
    amounts = json.loads(world.sql("SELECT amounts_json FROM finance_daily")[0]["amounts_json"])
    amounts.update(otherIncome=1000, otherExpense=3000)
    world.sql("UPDATE finance_daily SET amounts_json=?", (json.dumps(amounts),))
    result = world.call("m0", "PATCH", f"/daily-ledgers/{row['id']}", {**daily_body(revenueCents=200000), "version": 1})
    assert result.status_code == 200, result.text
    report = world.call("m0", "GET", "/profit-reports?year=2026&month=2026-11&shopId=A").json()
    assert report["totals"]["otherIncomeCents"] == 1000
    assert report["totals"]["otherExpenseCents"] == 3000


def test_imported_daily_revision_void_restore_keep_source_versions_and_original_bytes(client):
    from app.schemas.legacy_import import CommitImportRequest
    from app.services import legacy_calculation, legacy_import

    world = M2World(client, employees=0)
    document = {"version": 5, "shops": [{"id": "old-A", "name": "旧店"}], "employees": [], "shifts": [],
                "daily": [{"id": "old-day", "shopId": "old-A", "date": "2026-11-01", "liushui": 1000,
                           "transfer": 50, "refund": 20, "cost": 100, "adSpend": 50, "fencheng": 9999}],
                "settings": {}}
    raw = json.dumps(document, ensure_ascii=False, indent=2).encode()
    data = legacy_calculation.normalize(document)
    settings = client.app.state.settings
    with closing(connect_db(world.path)) as conn, write_lock, write_tx(conn):
        actor = conn.execute("SELECT * FROM users WHERE id='m0'").fetchone()
        preview = legacy_import.prepare(conn, actor, settings, raw, "original.json", data, 5)
        batch_id = preview["batch"]["id"]
        body = CommitImportRequest.model_validate({"version": 1, "shops": [{"legacyId": "old-A", "targetId": "A"}],
                                                  "employees": [], "reason": "导入历史"})
        legacy_import.commit(conn, actor, batch_id, body)
        raw_before, _ = legacy_import.original(conn, settings, batch_id)
    row = world.call("m0", "GET", "/daily-ledgers?dateFrom=2026-11-01&dateTo=2026-11-01&shopId=A").json()["items"][0]
    assert row["legacyLocked"] and row["version"] == 1
    source_id = row["sourceRecordId"]
    for action, version in (("update", 1), ("void", 2), ("restore", 3)):
        if action == "update":
            result = world.call("m0", "PATCH", f"/daily-ledgers/{row['id']}", {**daily_body(revenueCents=200000), "version": version, "reason": "明确修订历史"})
        else:
            result = world.call("m0", "POST", f"/daily-ledgers/{row['id']}/{action}", {"version": version, "reason": "历史状态修订"})
        assert result.status_code == 200, result.text
        assert result.json()["ledger"]["version"] == version + 1
        source = world.sql("SELECT version,voided FROM m5_legacy_records WHERE id=?", (source_id,))[0]
        assert source["version"] == version + 1
        assert bool(source["voided"]) == (action == "void")
    assert [r["version"] for r in world.sql("SELECT version FROM m5_legacy_versions WHERE record_id=? ORDER BY version", (source_id,))] == [1, 2, 3, 4]
    with closing(connect_db(world.path)) as conn:
        raw_after, _ = legacy_import.original(conn, settings, batch_id)
    assert raw_after == raw_before == raw
    report = world.call("m0", "GET", "/profit-reports?year=2026&month=2026-11&shopId=A").json()
    assert report["totals"]["netProfitCents"] is None
    assert report["totals"]["legacyCalculatedNetCents"] == 188000


@pytest.mark.parametrize("method,path,body", [
    ("POST", "/daily-ledgers", daily_body()),
    ("PUT", "/month-fees/A/2026-11", {"amountCents": 10, "version": 0, "reason": "抽成"}),
    ("GET", "/profit-reports?year=2026", None),
])
def test_finance_employee_forbidden(client, method, path, body):
    world = M2World(client, employees=1)
    assert_error(world.call("e0", method, path, body), "FORBIDDEN", 403)
