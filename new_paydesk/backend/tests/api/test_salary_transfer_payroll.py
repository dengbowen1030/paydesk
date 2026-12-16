"""Real HTTP decisions, business uploads, monthly settlements and SQLite rollbacks."""
from uuid import uuid4

import pytest

from m2_helpers import assert_error
from m4_helpers import M4World


def transfer(w, source, peer, direction="senderPlus", amount=1300):
    identifier = uuid4().hex
    upload = w.upload("e0", "business-entries", shift=source, entry_id=identifier)
    assert upload.status_code == 201, upload.text
    body = w.business_body(source, peer, upload.json()["fileId"], kind="salaryTransfer", mode="recent", amount=amount)
    body.update(targetEmployeeId=peer["employeeId"], salaryDirection=direction)
    result = w.call("e0", "PUT", f"/business-entries/{identifier}", body)
    assert result.status_code == 200, result.text
    return result.json()["entry"]


def review(w, entry, action="confirm", key=None):
    return w.call("m0", "POST", f"/business-entries/{entry['id']}/review",
                  {"version": entry["version"], "action": action, "reason": "核实换号"}, key)


def ready_pair(w):
    peer = w.ready(actor="e1")
    w.at("2026-12-02T13:10:00+08:00")
    source = w.ready(slot="afternoon")
    for shift in (source, peer):
        snapshot = w.snapshot(shift)
        assert snapshot.status_code in (200, 201), snapshot.text
    return source, peer


@pytest.mark.parametrize(("direction", "signed"), [("senderPlus", 1300), ("senderMinus", -1300)])
def test_transfer_to_employee_without_a_shift_needs_one_approval_and_reverses_both_wages(
    client, monkeypatch, direction, signed,
):
    w = M4World(client, monkeypatch)
    source = w.ready()
    assert w.snapshot(source).status_code == 201
    before = {uid: w.wage_detail(uid) for uid in ("e0", "e1")}
    assert not before["e1"]["shifts"] and before["e1"]["latestTotalCents"] == 0
    peer = {"employeeId": "e1", "employeeName": before["e1"]["employeeName"]}

    identifier = uuid4().hex
    upload = w.upload("e0", "business-entries", shift=source, entry_id=identifier)
    assert upload.status_code == 201, upload.text
    body = {
        "version": 0, "sourceShiftId": source["id"], "shopId": "A", "type": "salaryTransfer",
        "attributionMode": "employee", "targetEmployeeId": "e1", "salaryDirection": direction,
        "amountCents": 1300, "fileIds": [upload.json()["fileId"]], "note": "顾客换号",
    }
    saved = w.call("e0", "PUT", f"/business-entries/{identifier}", body)
    assert saved.status_code == 200, saved.text
    entry = saved.json()["entry"]
    assert entry["attributionMode"] == "employee" and entry["salaryPeer"] == peer
    assert entry["targetShiftId"] == entry["sourceShiftId"] == source["id"]
    detail = w.call("m0", "GET", f"/shifts/{source['id']}/review").json()
    pending, = detail["businessEntries"]
    assert not detail["ready"] and pending["checkedStatus"] == "pending" and pending["salaryPeer"] == peer

    def assert_original_wages():
        for uid, original in before.items():
            current = w.wage_detail(uid)
            assert current["latestTotalCents"] == original["latestTotalCents"]
            assert current["sourceHash"] == original["sourceHash"] and not current["adjustments"]
        assert not w.sql("SELECT 1 FROM schedules WHERE employee_id='e1'")
        assert not w.sql("SELECT 1 FROM work_entries WHERE employee_id='e1'")

    assert_original_wages()
    result = review(w, pending)
    assert result.status_code == 200, result.text
    approved = result.json()["entry"]
    assert approved["checkedStatus"] == "confirmed" and approved["salaryPeer"] == peer
    for uid, delta in (("e0", signed), ("e1", -signed)):
        doc = w.wage_detail(uid)
        assert doc["canConfirmOrRefresh"] and not doc["issues"]
        assert doc["latestTotalCents"] == before[uid]["latestTotalCents"] + delta
        assert doc["shiftCommissionCents"] == before[uid]["shiftCommissionCents"]
        line, = doc["adjustments"]
        assert line["type"] == "换号调薪" and line["signedAmountCents"] == delta
        assert line["date"] == source["date"] and line["shopId"] == "A"
    monthly = w.call("m0", "GET", "/payroll/monthly?month=2026-12&shopId=A").json()
    rows = {row["employeeId"]: row for row in monthly["items"]}
    assert rows["e1"]["shiftCount"] == 0 and rows["e1"]["totalWageCents"] == -signed
    assert monthly["totalWageCents"] == before["e0"]["latestTotalCents"]
    assert not w.payroll(source)["stale"]

    reset = review(w, approved, "reset")
    assert reset.status_code == 200, reset.text
    assert reset.json()["entry"]["checkedStatus"] == "pending"
    assert_original_wages()


@pytest.mark.parametrize(("direction", "signed"), [("senderPlus", 1300), ("senderMinus", -1300)])
def test_transfer_only_hits_direct_pay_once_and_can_be_reversed(client, monkeypatch, direction, signed):
    w = M4World(client, monkeypatch)
    source, peer = ready_pair(w)
    users = ("e0", "e1")
    before = [w.wage_detail(uid) for uid in users]
    entry = transfer(w, source, peer, direction)
    assert [w.wage_detail(uid)["sourceHash"] for uid in users] == [row["sourceHash"] for row in before]
    overview = w.call("m0", "GET", f"/reviews/overview?date={w.date}").json()["items"]
    assert {row["shift"]["id"]: row["pendingBusinessCount"] for row in overview} == {source["id"]: 1, peer["id"]: 0}
    result = review(w, entry, key="approve-only-once")
    assert result.status_code == 200, result.text
    assert result.json() == review(w, entry, key="approve-only-once").json()
    assert_error(review(w, entry), "REVIEW_CONFLICT")
    approved = result.json()["entry"]
    assert not approved["canEdit"] and approved["salaryDirection"] == direction
    assert len(w.sql("SELECT * FROM salary_transfer_postings")) == 1
    for uid, original, delta in zip(users, before, (signed, -signed)):
        doc = w.wage_detail(uid)
        assert doc["latestTotalCents"] == original["latestTotalCents"] + delta
        assert doc["shiftCommissionCents"] == original["shiftCommissionCents"]
        assert not doc["issues"] and doc["sourceHash"] != original["sourceHash"]
        line, = doc["adjustments"]
        assert line["type"] == "换号调薪" and line["signedAmountCents"] == delta and not line["canModify"]
        assert w.call("m0", "POST", f"/adjustments/{line['id']}/void",
                      {"version": line["version"], "reason": "不可拆分"}).status_code == 404
    month = w.call("m0", "GET", "/payroll/monthly?month=2026-12&shopId=A").json()
    assert month["totalWageCents"] == sum(row["latestTotalCents"] for row in before)
    assert {row["employeeId"]: row["netAdjustmentCents"] for row in month["items"]} == {"e0": signed, "e1": -signed}
    report = w.call("m0", "GET", "/profit-reports?year=2026&month=2026-12&shopId=A").json()
    assert report["totals"]["wagesCents"] == month["totalWageCents"]
    assert {item["key"]: item["totalCents"] for item in report["employees"]} == {
        "e0": before[0]["latestTotalCents"] + signed, "e1": before[1]["latestTotalCents"] - signed,
    }
    pending = review(w, approved, "reset").json()["entry"]
    assert [w.wage_detail(uid)["sourceHash"] for uid in users] == [row["sourceHash"] for row in before]
    assert review(w, pending).status_code == 200
    assert len(w.sql("SELECT * FROM wage_adjustments")) == 2
    assert len(w.sql("SELECT * FROM salary_transfer_postings WHERE reversed_at IS NOT NULL")) == 1


def test_transfer_preserves_published_totals_and_stales_pending_wages(client, monkeypatch):
    w = M4World(client, monkeypatch)
    source, peer = ready_pair(w)
    original = w.publish(w.confirm().json()["statement"])
    pending = w.confirm("e1").json()["statement"]
    entry = transfer(w, source, peer, amount=1301)
    approved = review(w, entry).json()["entry"]
    doc = w.wage_detail()
    assert doc["publishedTotalCents"] == original["amountCents"]
    assert doc["proposedDiffCents"] == 1301
    assert w.wage_detail("e1")["pendingIsStale"]
    assert_error(w.call("m0", "POST", f"/wages/statements/{pending['id']}/publish",
                        {"version": pending["version"], "reason": "试发过期单"}), "WAGE_STATEMENT_STALE")
    assert w.confirm().json()["statement"]["amountCents"] == 1301
    assert review(w, approved, "reset").status_code == 200
    assert w.wage_detail()["pendingIsStale"]
    assert w.confirm().json()["outcome"] == "cancelled_zero_difference"


def test_transfer_across_month_and_review_failure_are_atomic(client, monkeypatch):
    w = M4World(client, monkeypatch)
    w.at("2026-11-30T18:10:00+08:00")
    peer = w.enter("e1", ["A"], "2026-11-30", "evening")
    w.at("2026-12-01T06:10:00+08:00")
    source = w.enter(date="2026-12-01")
    entry = transfer(w, source, peer)
    # Failing the final audit step must undo both the decision and both wage changes.
    from app.api.v1 import m4_common
    from app.core.errors import AppError

    def fail(*args, **kwargs):
        raise AppError("REVIEW_CONFLICT", 409, "模拟事务失败")

    with monkeypatch.context() as patch:
        patch.setattr(m4_common, "record_audit", fail)
        assert_error(review(w, entry), "REVIEW_CONFLICT")
    assert not w.sql("SELECT * FROM salary_transfer_postings")
    assert review(w, entry).status_code == 200
    assert w.wage_detail("e1", "2026-11")["netAdjustmentCents"] == 0
    assert w.wage_detail("e1")["netAdjustmentCents"] == -1300
    assert w.wage_detail("e0")["netAdjustmentCents"] == 1300


def test_withdrawn_business_no_longer_blocks_review_or_payroll(client, monkeypatch):
    w = M4World(client, monkeypatch)
    source, peer = ready_pair(w)
    before = w.payroll(source)
    for entry in (w.business(source), transfer(w, source, peer)):
        rejected = review(w, entry, "reject").json()["entry"]
        path = f"/business-entries/{entry['id']}/withdraw"
        result = w.call("e0", "POST", path, {"version": rejected["version"], "reason": "撤回测试"})
        assert result.status_code == 200, result.text
        assert_error(review(w, result.json()["entry"]), "REVIEW_CONFLICT")
    after = w.payroll(source)
    assert after["readyForSnapshot"] and not after["stale"] and before["sourceHash"] == after["sourceHash"]
    assert not w.sql("SELECT * FROM wage_adjustments")
    detail = w.call("m0", "GET", f"/shifts/{source['id']}/review").json()
    assert detail["ready"] and detail["businessEntries"] == []
