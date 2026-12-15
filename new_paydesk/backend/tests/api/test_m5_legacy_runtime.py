"""Import atomicity, source preservation, historical arithmetic and wage linkage."""
from copy import deepcopy
import hashlib
import json
from uuid import uuid4

import pytest

from m1_helpers import PREFIX, create_user, db_rows, login


def sample():
    return {"version": 5, "shops": [{"id": "old-shop", "name": "历史一店"}], "employees": [{"id": "old-emp", "name": "历史员工", "rate": 70, "status": "active"}],
        "settings": {"defaultRate": 70, "defaultFormulaId": "formula-old", "monthFees": {"old-shop": {"2026-05": 2}}},
        "formulas": [{"id": "formula-old", "name": "原公式", "expr": "ROUND((上下班-退款+转账+佣金-存款-成本-售后)*提成比例-投流费,2)"}],
        "shifts": [{"id": "old-shift", "empId": "old-emp", "shopId": "old-shop", "date": "2026-05-16", "shiftType": "早班", "adSpend": 20,
            "formulaId": "formula-old", "modules": {"commute": {"start": [0], "end": [1000]}, "refund": [], "transfer": [], "commission": [], "deposit": [], "cost": [], "afterSales": []}, "checkedModules": {"refund": True}}],
        "daily": [{"id": "old-daily", "shopId": "old-shop", "date": "2026-05-16", "liushui": 1500, "cost": 100, "adSpend": 20}],
        "adjustments": [{"id": "old-adj", "empId": "old-emp", "shopId": "old-shop", "date": "2026-05-16", "nature": "bonus", "type": "临时奖惩", "amount": 10}],
        "expenses": [{"id": "old-exp", "shopId": "old-shop", "date": "2026-05-16", "nature": "expense", "type": "工具", "amount": 3}]}


def write(client, method, path, **kwargs):
    return getattr(client, method)(PREFIX + path, headers={"X-Request-Id": str(uuid4())}, **kwargs)


def preview(client, data=None, raw=None):
    raw = raw if raw is not None else json.dumps(data or sample(), ensure_ascii=False, indent=2).encode()
    response = write(client, "post", "/imports/preview", files={"file": ("old.json", raw, "application/json")})
    assert response.status_code == 200, response.text
    return response.json(), raw


def commit(client, view, **extra):
    body = {"version": view["batch"]["version"], "shops": [{"legacyId": row["legacyId"], "targetId": row["candidateIds"][0] if row["candidateIds"] else None} for row in view["shops"]],
        "employees": [{"legacyId": row["legacyId"], "targetId": row["candidateIds"][0] if row["candidateIds"] else None} for row in view["employees"]], "reason": "核对旧账", **extra}
    return write(client, "post", "/imports/" + view["batch"]["id"] + "/commit", json=body)


def imported(client):
    view, raw = preview(client)
    response = commit(client, view)
    assert response.status_code == 200, response.text
    return view, raw, response.json()


def test_original_idempotency_main_views_and_privacy(client, manager):
    view, raw, result = imported(client)
    assert result["importedCount"] == 5
    assert len(result["accounts"]) == 1
    assert result["batch"]["rawSha256"] == hashlib.sha256(raw).hexdigest()
    original = client.post(PREFIX + "/imports/" + view["batch"]["id"] + "/original")
    assert original.status_code == 200 and original.content == raw
    account = result["accounts"][0]
    assert not db_rows(client, "SELECT * FROM wage_statements")
    assert not db_rows(client, "SELECT * FROM wage_payments")
    wages = client.get(PREFIX + "/wages", params={"month": "2026-05"})
    assert wages.status_code == 200, wages.text
    row = next(item for item in wages.json()["items"] if item["employeeId"] == account["userId"])
    assert row["historicalCalculatedCents"] == 68000 and row["latestTotalCents"] == 69000
    assert row["historicalCompletionStatus"] == "unknown"
    assert row["publishedTotalCents"] == 0
    same, _ = preview(client, raw=raw)
    repeated = commit(client, same)
    assert repeated.status_code == 200 and repeated.json()["duplicate"]
    altered_format, _ = preview(client, raw=json.dumps(sample(), ensure_ascii=False).encode())
    repeated = commit(client, altered_format)
    assert repeated.status_code == 200 and repeated.json()["duplicate"]
    assert len(db_rows(client, "SELECT * FROM m5_legacy_records")) == 5
    audit = db_rows(client, "SELECT after_json FROM audit_logs WHERE action='legacy.commit'")
    assert account["initialPassword"] not in str(audit)
    assert login(client, account["name"], account["initialPassword"]).status_code == 200
    assert client.get(PREFIX + "/imports").status_code == 403
    assert client.get(PREFIX + "/imports/" + view["batch"]["id"] + "/reconciliation").status_code == 403
    assert client.get(PREFIX + "/manual-shifts").status_code == 403
    assert client.get(PREFIX + "/wages").json()["items"] == []


def test_source_linked_adjustment_can_be_voided_once_and_keeps_its_history(client, manager):
    imported(client)
    row = client.get(PREFIX + "/adjustments").json()["items"][0]
    assert row["isHistorical"] and row["legacyLocked"] and row["canModify"]
    path = "/adjustments/" + row["id"] + "/void"
    result = write(client, "post", path, json={"version": row["version"], "reason": "撤销重复奖惩"})
    assert result.status_code == 200, result.text
    voided = result.json()["adjustment"]
    assert voided["voided"] and not voided["canModify"]
    assert voided["history"][0]["reason"] == "撤销重复奖惩"
    assert client.get(PREFIX + "/adjustments").json()["items"] == []
    rows = client.get(PREFIX + "/adjustments", params={"includeVoided": True}).json()
    assert rows["items"] == [voided] and rows["summary"]["netAdjustmentCents"] == 0
    repeated = write(client, "post", path, json={"version": voided["version"], "reason": "重复作废"})
    assert repeated.status_code == 409 and repeated.json()["error"]["code"] == "ADJUSTMENT_LOCKED"


def test_cross_backup_requires_explicit_revision(client, manager):
    first, raw, _ = imported(client)
    data = sample(); data["shifts"][0]["modules"]["commute"]["end"] = [1100]
    view, _ = preview(client, data)
    assert commit(client, view).status_code == 409
    assert len(db_rows(client, "SELECT * FROM m5_legacy_records")) == 5
    revisions = [{"key": row["key"], "action": "revise", "version": row["currentVersion"]} for row in view["conflicts"] if row["type"] == "revision"]
    response = commit(client, view, conflicts=revisions)
    assert response.status_code == 200, response.text
    assert response.json()["revisedCount"] == 1
    row = db_rows(client, "SELECT * FROM m5_legacy_records WHERE kind='shifts'")[0]
    assert row["version"] == 2 and row["calculated_cents"] == 75000
    assert len(db_rows(client, "SELECT * FROM m5_legacy_versions WHERE record_id=?", (row["id"],))) == 2
    assert client.post(PREFIX + "/imports/" + first["batch"]["id"] + "/original").content == raw
    assert len(db_rows(client, "SELECT * FROM history_roster")) == 1


def test_blank_future_retains_calculation_but_blocks_confirmation(client, manager):
    data = sample(); data["shifts"][0]["date"] = "2099-01-01"; data["shifts"][0]["modules"]["commute"] = {"start": [], "end": []}
    view, _ = preview(client, data); result = commit(client, view)
    assert result.status_code == 200, result.text
    shifts = client.get(PREFIX + "/manual-shifts").json()["items"]
    assert shifts[0]["calculatedCents"] == -2000 and shifts[0]["inputState"] == "blank" and shifts[0]["isFuture"]
    wages = client.get(PREFIX + "/wages", params={"month": "2099-01"}).json()["items"][0]
    assert not wages["canConfirmOrRefresh"] and wages["historicalCalculatedCents"] == -2000
    assert not db_rows(client, "SELECT * FROM wage_statements")


def test_manual_without_import_and_live_conflict(client, manager):
    employee = create_user(client)
    response = client.post(PREFIX + "/shops", json={"name": "手工店铺", "version": 0})
    assert response.status_code == 201, response.text
    shop = response.json()["shop"]
    body = {"shopId": shop["id"], "employeeId": employee["id"], "date": "2026-05-16", "slot": "morning", "rateBp": 7000, "adSpendCents": 2000,
        "formulaExpr": "ROUND(上下班*提成比例-投流费,2)", "modules": {"commuteStart": [0], "commuteEnd": [100000], "refund": [], "transfer": [], "commission": [], "deposit": [], "cost": [], "afterSales": []}, "reason": "手工补录"}
    created = write(client, "post", "/manual-shifts", json=body)
    assert created.status_code == 201, created.text
    shift = created.json()["shift"]
    assert shift["calculatedCents"] == 68000
    batch = client.get(PREFIX + "/imports/" + shift["importId"]).json()["batch"]
    assert batch["sourceKind"] == "manual" and not batch["originalAvailable"] and batch["rawSha256"] is None
    revised = write(client, "patch", "/manual-shifts/" + shift["id"], json={**body, "version": 1, "adSpendCents": 3000})
    assert revised.status_code == 200, revised.text
    assert revised.json()["shift"]["version"] == 2 and len(revised.json()["shift"]["history"]) == 2
    assert write(client, "post", "/manual-shifts", json=body).status_code == 409
    live = write(client, "post", "/schedules", json={"date": body["date"], "slot": body["slot"], "employeeId": employee["id"], "shopIds": [shop["id"]], "reason": "重复排班"})
    assert live.status_code == 409, live.text


def test_invalid_file_rolls_back_and_reconciliation_not_faked(client, manager):
    data = sample(); data["shifts"][0]["shopId"] = "missing"
    response = write(client, "post", "/imports/preview", files={"file": ("bad.json", json.dumps(data).encode(), "application/json")})
    assert response.status_code == 422
    assert not db_rows(client, "SELECT * FROM m5_imports")
    view, _, _ = imported(client)
    report = client.get(PREFIX + "/imports/" + view["batch"]["id"] + "/reconciliation")
    assert report.status_code == 200 and report.json()["status"] == "not_run"


def test_reconciliation_counts_months_and_groups_only_matching_employee_date_and_slot(client, manager):
    data = sample()
    data["shops"].append({"id": "other-shop", "name": "历史二店"})
    data["employees"].append({"id": "other-emp", "name": "历史同事", "rate": 70, "status": "active"})
    other = dict(deepcopy(data["shifts"][0]), id="second", shopId="other-shop")
    other["modules"]["commute"]["end"] = [0]
    data["shifts"].extend([
        other,
        dict(other, id="new-slot", shiftType="下午班"),
        dict(other, id="new-date", date="2026-05-17"),
        dict(other, id="new-employee", empId="other-emp"),
        dict(other, id="other-month", date="2026-04-28", adSpend=0),
    ])
    data["daily"].append(dict(data["daily"][0], shopId="other-shop", id="daily2"))
    data["settings"]["monthFees"]["other-shop"] = {"2026-05": 3, "2026-06": 4}
    data["expenses"].append(dict(data["expenses"][0], id="expense2", amount=6, nature="income"))
    view, _ = preview(client, data)
    path = PREFIX + "/imports/" + view["batch"]["id"] + "/reconciliation"
    assert client.get(path).json()["months"] == []
    result = commit(client, view)
    assert result.status_code == 200, result.text
    report = client.get(path)
    assert report.status_code == 200, report.text
    assert report.json()["status"] == "not_run"
    assert report.json()["months"] == [
        dict(month="2026-04", daily=0, shifts=1, schedules=1, crossShopShifts=0,
             adjustments=0, expenses=0, monthFees=0, negativeWages=0),
        dict(month="2026-05", daily=2, shifts=5, schedules=4, crossShopShifts=1,
             adjustments=1, expenses=2, monthFees=2, negativeWages=4),
        dict(month="2026-06", daily=0, shifts=0, schedules=0, crossShopShifts=0,
             adjustments=0, expenses=0, monthFees=1, negativeWages=0),
    ]


def test_reconciliation_preserves_oracle_result_and_uses_current_first_batch_rows(client, manager):
    first, _, _ = imported(client)
    identifier = first["batch"]["id"]
    path = PREFIX + "/imports/" + identifier + "/reconciliation"
    # The independent verifier stores a report without a months field.
    stored = {"importId": identifier, "status": "failed", "message": "差额待核查", "differenceCount": 1,
              "details": [{"group": "shifts", "key": "old-shift", "differenceCents": 1}]}
    db_rows(client, "UPDATE m5_imports SET reconciliation_json=? WHERE id=?", (json.dumps(stored), identifier))
    report = client.get(path).json()
    assert {key: report[key] for key in stored} == stored
    assert report["months"][0]["negativeWages"] == 0
    revised = sample()
    revised["shifts"][0]["modules"]["commute"]["end"] = [0]
    revised["daily"].append(dict(revised["daily"][0], id="fresh", date="2026-05-17"))
    view, _ = preview(client, revised)
    resolution = [{"key": row["key"], "action": "revise", "version": row["currentVersion"]}
                  for row in view["conflicts"] if row["type"] == "revision"]
    result = commit(client, view, conflicts=resolution)
    assert result.status_code == 200, result.text
    expense = db_rows(client, "SELECT id, version FROM expenses")[0]
    void = write(client, "post", "/expenses/" + expense["id"] + "/void",
                 json={"version": expense["version"], "reason": "原始支出已作废"})
    assert void.status_code == 200, void.text
    first_report = client.get(path).json()
    assert first_report["status"] == "not_run"
    assert first_report["months"] == [
        dict(month="2026-05", daily=1, shifts=1, schedules=1, crossShopShifts=0,
             adjustments=1, expenses=0, monthFees=1, negativeWages=1)
    ]
    second_report = client.get(PREFIX + "/imports/" + view["batch"]["id"] + "/reconciliation").json()
    assert second_report["months"] == [
        dict(month="2026-05", daily=1, shifts=0, schedules=0, crossShopShifts=0,
             adjustments=0, expenses=0, monthFees=0, negativeWages=0)
    ]


def test_historical_revision_marks_difference_stale_without_touching_published(client, manager):
    view, raw, result = imported(client)
    employee_id = result["accounts"][0]["userId"]
    path = "/wages/2026-05/employees/" + employee_id
    def confirm_current():
        detail = client.get(PREFIX + path).json()
        pending = next((item for item in detail["statements"] if item["id"] == detail["pendingStatementId"]), None)
        return write(client, "post", "/wages/confirm", json={"employeeId": employee_id, "month": "2026-05", "sourceHash": detail["sourceHash"], "latestRevision": detail["latestRevision"],
            "expectedPendingId": pending["id"] if pending else None, "expectedPendingVersion": pending["version"] if pending else None, "reason": "明确确认历史计算值"})
    confirmed = confirm_current()
    assert confirmed.status_code == 200, confirmed.text
    statement = confirmed.json()["statement"]
    published = write(client, "post", f"/wages/statements/{statement['id']}/publish", json={"version": statement["version"], "reason": "明确公布"})
    assert published.status_code == 200, published.text
    frozen = db_rows(client, "SELECT amount_cents,snapshot_json FROM wage_statements WHERE id=?", (statement["id"],))[0]
    shift = client.get(PREFIX + "/manual-shifts").json()["items"][0]
    body = {key: shift[key] for key in ("importId", "shopId", "employeeId", "date", "slot", "modules", "checkedModules", "rateBp", "adSpendCents", "formulaExpr", "note", "version")}
    body["modules"]["commuteEnd"] = [110000]; body["reason"] = "修订原输入"
    assert write(client, "patch", "/manual-shifts/" + shift["id"], json=body).status_code == 200
    first_diff = confirm_current().json()["statement"]
    assert first_diff["amountCents"] == 7000
    adjustment = client.get(PREFIX + "/adjustments", params={"month": "2026-05"}).json()["items"][0]
    assert adjustment["isHistorical"] and adjustment["legacyLocked"] and adjustment["canModify"]
    assert "sourceRecordId" not in adjustment
    change = {key: adjustment[key] for key in ("shopId", "employeeId", "date", "type", "nature", "amountCents", "note", "version")}
    change.update(amountCents=2000, reason="修订历史奖惩")
    revised = write(client, "patch", "/adjustments/" + adjustment["id"], json=change)
    assert revised.status_code == 200, revised.text
    assert revised.json()["adjustment"]["canModify"] is True
    event = revised.json()["adjustment"]["history"][0]
    assert "canModify" not in event["before"] and "canModify" not in event["after"]
    detail = client.get(PREFIX + path).json()
    assert detail["pendingIsStale"]
    assert write(client, "post", f"/wages/statements/{first_diff['id']}/publish", json={"version": first_diff["version"], "reason": "旧差额"}).status_code == 409
    refreshed = confirm_current().json()["statement"]
    assert refreshed["amountCents"] == 8000
    assert db_rows(client, "SELECT amount_cents,snapshot_json FROM wage_statements WHERE id=?", (statement["id"],))[0] == frozen
    source = db_rows(client, "SELECT * FROM m5_legacy_records WHERE kind='adjustments'")[0]
    assert source["version"] == 2 and source["calculated_cents"] == 2000
    assert client.post(PREFIX + "/imports/" + view["batch"]["id"] + "/original").content == raw


def test_v1_normalization_and_frozen_backup_rate():
    from app.services import legacy_calculation as calc
    data = {"employees": [{"id": "e", "name": "历史员工", "rate": 70}], "shifts": [{"id": "s", "empId": "e", "date": "2026-05-16", "shiftType": "早班", "startData": 0, "endData": 1000, "adSpend": 20}],
            "daily": [], "settings": {"defaultRate": 10, "monthFees": {"2026-05": 3}}}
    normalized = calc.normalize(data)
    assert normalized["version"] == 6
    assert normalized["shifts"][0]["shopId"] == normalized["shops"][0]["id"]
    assert normalized["settings"]["monthFees"][normalized["shops"][0]["id"]]["2026-05"] == 3
    assert calc.shift_calculation(normalized, normalized["shifts"][0])[0] == 68000
    normalized["employees"][0]["rate"] = 1
    normalized["settings"]["defaultRate"] = 1
    assert calc.shift_calculation(normalized, normalized["shifts"][0])[0] == 68000


def test_existing_live_history_overlap_keeps_each_shop_only_once(client, manager, monkeypatch):
    from contextlib import closing
    from app.core.db import connect_db
    from app.services import wages, payroll
    _, _, result = imported(client)
    employee = result["accounts"][0]["userId"]
    other = client.post(PREFIX + "/shops", json={"name": "新账二店", "version": 0}).json()["shop"]["id"]
    old_shop = db_rows(client, "SELECT shop_id FROM m5_legacy_records WHERE kind='shifts'")[0]["shop_id"]
    def fake_state(conn, shift, calculate=False):
        units = [{"shopId": sid, "latestSnapshot": {"id": i + 1, "revision": 1, "sourceHash": "frozen", "calculation": {"amountCents": amount}}} for i, (sid, amount) in enumerate(((old_shop, 68000), (other, 10000)))]
        return {"issues": [], "hasSnapshot": True, "stale": False, "latestRevision": 1, "sourceHash": "live", "totalSnapshotCents": 78000, "shops": units}
    monkeypatch.setattr(payroll, "state", fake_state)
    with closing(connect_db(client.app.state.settings.db_path)) as conn:
        conn.execute("INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at) VALUES('existing-overlap','2026-05-16','morning',?,?,1,1)", (employee, json.dumps([old_shop, other])))
        doc = wages.source(conn, employee, "2026-05")
    assert doc["historicalCalculatedCents"] == 68000
    assert doc["shiftCommissionCents"] == 78000 and doc["latestTotalCents"] == 79000
    assert not doc["canConfirmOrRefresh"] and any("重叠" in issue for issue in doc["issues"])


def history_state(client):
    tables = ("m5_imports", "m5_legacy_records", "m5_legacy_versions", "m5_legacy_links", "history_roster", "finance_daily", "finance_month_fees", "expenses", "adjustments", "users", "audit_logs", "idempotency_keys")
    return {table: db_rows(client, "SELECT * FROM " + table + " ORDER BY rowid") for table in tables}


def manual_body(shift, **changes):
    body = {key: shift[key] for key in ("importId", "shopId", "employeeId", "date", "slot", "modules", "checkedModules", "rateBp", "adSpendCents", "formulaExpr", "note", "version")}
    return {**body, "reason": "定点修订验证", **changes}


@pytest.mark.parametrize("reverse", [False, True])
def test_r4_cross_backup_cannot_move_onto_unchanged_history(client, manager, reverse):
    data = sample()
    other = deepcopy(data["shifts"][0]); other.update(id="unchanged-shift", date="2026-05-17")
    data["shifts"].append(other)
    first, first_raw = preview(client, data)
    assert commit(client, first).status_code == 200
    data["shifts"][0]["date"] = other["date"]
    if reverse:
        data["shifts"].reverse()
    second, second_raw = preview(client, data)
    revisions = [{"key": row["key"], "action": "revise", "version": row["currentVersion"]} for row in second["conflicts"] if row["type"] == "revision"]
    before = history_state(client)
    response = commit(client, second, conflicts=revisions)
    assert response.status_code == 409 and response.json()["error"]["code"] == "IMPORT_CONFLICT", response.text
    assert history_state(client) == before
    for view, raw in ((first, first_raw), (second, second_raw)):
        assert client.post(PREFIX + "/imports/" + view["batch"]["id"] + "/original").content == raw


def test_r4_import_and_manual_revisions_cannot_move_onto_live_shift(client, manager):
    first, raw, _ = imported(client)
    shift = client.get(PREFIX + "/manual-shifts").json()["items"][0]
    live = write(client, "post", "/schedules", json={"date": "2026-05-17", "slot": shift["slot"], "employeeId": shift["employeeId"], "shopIds": [shift["shopId"]], "reason": "新账已占用"})
    assert live.status_code == 201, live.text
    data = sample(); data["shifts"][0]["date"] = "2026-05-17"
    second, _ = preview(client, data)
    revisions = [{"key": row["key"], "action": "revise", "version": row["currentVersion"]} for row in second["conflicts"] if row["type"] == "revision"]
    before = history_state(client)
    response = commit(client, second, conflicts=revisions)
    assert response.status_code == 409 and response.json()["error"]["code"] == "IMPORT_CONFLICT", response.text
    assert history_state(client) == before
    manual = write(client, "patch", "/manual-shifts/" + shift["id"], json=manual_body(shift, date="2026-05-17"))
    assert manual.status_code == 409 and manual.json()["error"]["code"] == "IMPORT_CONFLICT", manual.text
    assert history_state(client) == before
    assert client.post(PREFIX + "/imports/" + first["batch"]["id"] + "/original").content == raw


def test_r4_manual_revision_cannot_move_onto_history(client, manager):
    imported(client)
    first = client.get(PREFIX + "/manual-shifts").json()["items"][0]
    body = manual_body(first, date="2026-05-17"); body.pop("version")
    created = write(client, "post", "/manual-shifts", json=body)
    assert created.status_code == 201, created.text
    before = history_state(client)
    response = write(client, "patch", "/manual-shifts/" + first["id"], json=manual_body(first, date="2026-05-17"))
    assert response.status_code == 409 and response.json()["error"]["code"] == "IMPORT_CONFLICT", response.text
    assert history_state(client) == before


@pytest.mark.parametrize("kind,target", [("daily", "history"), ("daily", "live"), ("monthFees", "history"), ("monthFees", "live")])
def test_r4_finance_source_revision_checks_final_shop_occupancy(client, manager, kind, target):
    from contextlib import closing
    from app.core.db import connect_db
    from app.core.errors import AppError
    from app.core.locks import write_tx
    from app.services.legacy_import import revise_finance_record

    data = sample()
    if target == "history":
        data["shops"].append({"id": "old-shop-two", "name": "历史二店"})
        if kind == "daily":
            data["daily"].append({**data["daily"][0], "id": "old-daily-two", "shopId": "old-shop-two"})
        else:
            data["settings"]["monthFees"]["old-shop-two"] = {"2026-05": 3}
    view, raw = preview(client, data)
    assert commit(client, view).status_code == 200
    old = db_rows(client, "SELECT * FROM m5_legacy_records WHERE kind=? ORDER BY rowid", (kind,))[0]
    if target == "history":
        destination = db_rows(client, "SELECT shop_id FROM m5_legacy_records WHERE kind=? AND id<>?", (kind, old["id"]))[0]["shop_id"]
    else:
        destination = client.post(PREFIX + "/shops", json={"name": "经营新店", "version": 0}).json()["shop"]["id"]
        if kind == "daily":
            response = write(client, "post", "/daily-ledgers", json={"shopId": destination, "date": "2026-05-16", "revenueCents": 1000, "transferCents": 0, "refundCents": 0, "costCents": 0, "adSpendCents": 0, "shareCents": 0, "reason": "新账日流水"})
            assert response.status_code == 201, response.text
        else:
            response = write(client, "put", "/month-fees/" + destination + "/2026-05", json={"version": 0, "amountCents": 100, "reason": "新账月费"})
            assert response.status_code == 200, response.text
    before = history_state(client)
    with closing(connect_db(client.app.state.settings.db_path)) as conn:
        actor = conn.execute("SELECT * FROM users WHERE role='manager'").fetchone()
        with pytest.raises(AppError) as caught, write_tx(conn):
            revise_finance_record(conn, actor, old["id"], source=json.loads(old["source_json"]), reason="调整归属", shop_id=destination, expected_version=1)
        assert caught.value.code == "IMPORT_CONFLICT"
    assert history_state(client) == before
    assert client.post(PREFIX + "/imports/" + view["batch"]["id"] + "/original").content == raw


def test_r4_import_receipt_returns_password_once_and_sanitizes_old_replay(client, manager):
    from contextlib import closing
    from app.core.db import connect_db

    view, _ = preview(client)
    payload = {"version": view["batch"]["version"], "shops": [{"legacyId": row["legacyId"], "targetId": None} for row in view["shops"]],
        "employees": [{"legacyId": row["legacyId"], "targetId": None} for row in view["employees"]], "reason": "回执验证"}
    request_id = uuid4().hex
    path = PREFIX + "/imports/" + view["batch"]["id"] + "/commit"
    first = client.post(path, json=payload, headers={"X-Request-Id": request_id})
    assert first.status_code == 200, first.text
    original = first.json(); account = original["accounts"][0]
    assert account["initialPassword"]
    receipt = db_rows(client, "SELECT response_json FROM idempotency_keys WHERE request_id=?", (request_id,))[0]["response_json"]
    assert account["initialPassword"] not in receipt
    assert json.loads(receipt)["accounts"][0] == {**account, "initialPassword": ""}
    users_before = db_rows(client, "SELECT * FROM users ORDER BY id")
    source_before = db_rows(client, "SELECT * FROM m5_legacy_records ORDER BY id")
    replay = client.post(path, json=payload, headers={"X-Request-Id": request_id})
    assert replay.status_code == 200 and replay.json() == json.loads(receipt)
    assert any("未保留" in warning and "人员管理" in warning for warning in replay.json()["warnings"])
    # Simulate a pre-fix receipt, then ensure replay also removes its stored secret.
    with closing(connect_db(client.app.state.settings.db_path)) as conn:
        conn.execute("UPDATE idempotency_keys SET response_json=? WHERE request_id=?", (json.dumps(original, ensure_ascii=False), request_id))
    old_replay = client.post(path, json=payload, headers={"X-Request-Id": request_id})
    assert old_replay.status_code == 200 and old_replay.json() == replay.json()
    assert account["initialPassword"] not in db_rows(client, "SELECT response_json FROM idempotency_keys WHERE request_id=?", (request_id,))[0]["response_json"]
    assert db_rows(client, "SELECT * FROM users ORDER BY id") == users_before
    assert db_rows(client, "SELECT * FROM m5_legacy_records ORDER BY id") == source_before
    assert account["initialPassword"] not in str(db_rows(client, "SELECT * FROM audit_logs WHERE action='legacy.commit'"))
    assert login(client, account["name"], account["initialPassword"]).status_code == 200


def test_r4_yuan_rejects_lossy_cent_conversion_and_keeps_normal_values():
    from decimal import Decimal
    from app.core.errors import AppError
    from app.services import legacy_calculation as calc

    for amount in (0, 1, -1, 12345, -12345, 9007199254740900):
        assert Decimal(str(calc.yuan(amount))) * 100 == amount
    for amount in (9007199254740991, -9007199254740991):
        with pytest.raises(AppError) as caught:
            calc.yuan(amount)
        assert caught.value.code == "VALIDATION_ERROR"


def test_r4_lossy_manual_and_adjustment_inputs_roll_back(client, manager):
    from contextlib import closing
    from app.core.db import connect_db
    from app.core.errors import AppError
    from app.core.locks import write_tx
    from app.schemas.adjustments import UpdateAdjustmentRequest
    from app.services import adjustments

    first, raw, _ = imported(client)
    shift = client.get(PREFIX + "/manual-shifts").json()["items"][0]
    modules = deepcopy(shift["modules"]); modules["commuteEnd"] = [9007199254740991]
    before = history_state(client)
    revised = write(client, "patch", "/manual-shifts/" + shift["id"], json=manual_body(shift, modules=modules))
    assert revised.status_code == 422 and "无损" in revised.text, revised.text
    assert history_state(client) == before
    new = manual_body(shift, date="2026-05-17", modules=modules, importId=None); new.pop("version")
    created = write(client, "post", "/manual-shifts", json=new)
    assert created.status_code == 422 and "无损" in created.text, created.text
    assert history_state(client) == before
    adjustment = client.get(PREFIX + "/adjustments", params={"month": "2026-05"}).json()["items"][0]
    body = {key: adjustment[key] for key in ("shopId", "employeeId", "date", "type", "nature", "amountCents", "note", "version")}
    body.update(amountCents=9007199254740991, reason="精度边界验证")
    response = write(client, "patch", "/adjustments/" + adjustment["id"], json=body)
    # M4's tighter public cap rejects this before reaching the conversion helper.
    assert response.status_code == 422 and response.json()["error"]["code"] == "VALIDATION_ERROR", response.text
    assert history_state(client) == before
    # Exercise the service guard too: its prior mirror UPDATE must roll back.
    service_body = UpdateAdjustmentRequest.model_validate({**body, "amountCents": 1000}).model_copy(update={"amount_cents": 9007199254740991})
    with closing(connect_db(client.app.state.settings.db_path)) as conn:
        actor = conn.execute("SELECT * FROM users WHERE role='manager'").fetchone()
        with pytest.raises(AppError) as caught, write_tx(conn):
            adjustments.save(conn, actor, service_body, adjustment["id"])
        assert caught.value.code == "VALIDATION_ERROR" and "无损" in caught.value.message
    assert history_state(client) == before
    assert client.post(PREFIX + "/imports/" + first["batch"]["id"] + "/original").content == raw
