"""Manager-assisted entry uses the real upload, review and payroll paths."""
import json
from uuid import uuid4

import pytest

from app.services import wecom
from m3_helpers import assert_error
from m4_helpers import M4World


def draft(w, shift, kind="cost", target=None):
    entry_id = uuid4().hex
    image = w.upload("m0", "business-entries", shift=shift, entry_id=entry_id)
    assert image.status_code == 201, image.text
    body = w.business_body(shift, target or shift, image.json()["fileId"], kind=kind, reason="核实遗漏订单")
    body["reviewOnBehalfOfEmployeeId"] = shift["employeeId"]
    if kind == "salaryTransfer":
        body.pop("targetShiftId")
        body.update(attributionMode="employee", targetEmployeeId="e1", salaryDirection="senderPlus")
    return "/business-entries/" + entry_id, body


def entry(response):
    assert response.status_code == 200, response.text
    return response.json()["entry"]


def review(w, path, version, action):
    return entry(w.call("m1", "POST", path + "/review", {"version": version, "action": action, "reason": "核对订单"}))


def test_manager_targets_do_not_expose_unpublished_shifts_to_employees(client, monkeypatch):
    w = M4World(client, monkeypatch)
    w.at("2026-12-02T13:10:00+08:00")
    source = w.schedule(shops=["A", "B"], slot="afternoon")
    recent = w.schedule("e2")
    repeated = w.schedule("e1", date="2026-12-01", slot="overnight")
    w.schedule("e1", date="2026-12-01", slot="evening")
    outside = w.schedule("e3", date="2026-12-01", slot="afternoon")
    targets = f"/shifts/{source['id']}/business-targets?shopId=A&date={w.date}"
    assert not w.call("e0", "GET", targets).json()["reviewShiftTargets"]
    choices = w.call("m0", "GET", targets).json()["reviewShiftTargets"]
    assert [row["id"] for row in choices] == [source["id"], recent["id"], repeated["id"]]
    assert all(row["shopIds"] == ["A"] for row in choices)
    assert (choices[1]["employeeName"], choices[1]["slot"], choices[1]["date"]) == ("e2", "morning", w.date)
    path, body = draft(w, source, target=outside)
    assert_error(w.call("m0", "PUT", path, body), "BUSINESS_CONFLICT")
    saved = entry(w.call("m0", "PUT", path, dict(body, targetShiftId=repeated["id"])))
    assert saved["sourceShiftId"] == source["id"] and saved["targetShiftId"] == repeated["id"]
    assert not w.sql("SELECT * FROM work_entries")
    w.legacy_schedule("e5", slot="morning")
    current = w.call("m0", "GET", targets + "&entryId=" + saved["id"]).json()["reviewShiftTargets"]
    assert repeated["id"] in {row["id"] for row in current}


@pytest.mark.parametrize("kind", ["refund", "transfer", "usedDeposit", "deposit", "cost", "afterSales"])
def test_manager_entry_is_pending_audited_and_read_only_to_the_employee(client, monkeypatch, kind):
    w = M4World(client, monkeypatch)
    source = w.schedule()
    path, body = draft(w, source, kind)
    key = uuid4().hex
    saved = entry(w.call("m0", "PUT", path, body, key))
    assert entry(w.call("m0", "PUT", path, body, key)) == saved
    assert saved["reviewOnBehalfOfEmployeeId"] == "e0" and saved["submitterId"] == "m0"
    assert saved["checkedStatus"] == "pending" and not saved["isAfterShiftSupplement"]
    assert saved["history"][0]["actorName"] == "m0" and saved["history"][0]["reason"] == body["reason"]
    detail = w.call("m0", "GET", f"/shifts/{source['id']}/review").json()
    assert detail["businessEntries"][0]["reviewOnBehalfOfEmployeeId"] == "e0"
    item, = w.call("e0", "GET", f"/shifts/{source['id']}/business-entries").json()["items"]
    assert not item["canEdit"] and not item["canWithdraw"]
    body.pop("reviewOnBehalfOfEmployeeId")
    edit = dict(body, version=1, amountCents=5000, reason="更正金额")
    assert_error(w.call("e0", "PUT", path, edit), "FORBIDDEN", 403)
    assert entry(w.call("m1", "PUT", path, edit))["reviewOnBehalfOfEmployeeId"] == "e0"


def test_manager_salary_transfer_preserves_both_employees_and_original_operator(client, monkeypatch):
    w = M4World(client, monkeypatch)
    source = w.schedule()
    path, body = draft(w, source, "salaryTransfer")
    for actor in ("e0", "e1"):
        assert_error(w.call(actor, "PUT", path, body), "FORBIDDEN", 403)
    assert_error(w.call("m0", "PUT", path, dict(body, reviewOnBehalfOfEmployeeId=None)), "FORBIDDEN", 403)
    assert_error(w.call("m0", "PUT", path, dict(body, reviewOnBehalfOfEmployeeId="e2")), "BUSINESS_CONFLICT")
    for changes in (dict(reason=" "), dict(targetEmployeeId="e0"), dict(targetEmployeeId="m1"), dict(fileIds=[])):
        assert_error(w.call("m0", "PUT", path, {**body, **changes}), "VALIDATION_ERROR", 422)
    key = uuid4().hex
    saved = entry(w.call("m0", "PUT", path, body, key))
    assert entry(w.call("m0", "PUT", path, body, key)) == saved
    assert saved["submitterId"] == saved["reviewOnBehalfOfEmployeeId"] == "e0"
    assert saved["salaryPeer"]["employeeId"] == "e1"
    assert w.sql("SELECT uploader_id FROM proof_files") == [{"uploader_id": "m0"}]
    assert w.sql("SELECT actor_id FROM business_versions") == [{"actor_id": "m0"}]
    log, = w.sql("SELECT * FROM audit_logs WHERE action='business.save'")
    assert log["actor_id"] == "m0" and json.loads(log["after_json"])["reviewOnBehalfOfEmployeeId"] == "e0"
    assert not w.sql("SELECT * FROM wage_adjustments")
    body.pop("reviewOnBehalfOfEmployeeId")
    edit = dict(body, version=1, salaryDirection="senderMinus", reason="核实方向")
    for employee in ("e0", "e1"):
        item, = w.call(employee, "GET", f"/shifts/{source['id']}/business-entries").json()["items"]
        assert not item["canEdit"] and not item["canWithdraw"]
        assert_error(w.call(employee, "PUT", path, edit), "FORBIDDEN", 403)
        assert_error(w.upload(employee, "business-entries", shift=source, entry_id=saved["id"]), "FORBIDDEN", 403)
        assert_error(w.call(employee, "POST", path + "/withdraw", {"version": 1, "reason": "撤销"}), "FORBIDDEN", 403)
    revised = entry(w.call("m1", "PUT", path, edit))
    assert revised["checkedStatus"] == "pending" and revised["history"][0]["actorName"] == "m1"
    assert review(w, path, 2, "confirm")["checkedStatus"] == "confirmed"
    for uid, delta in (("e0", -3025), ("e1", 3025)):
        adjustment, = w.wage_detail(uid)["adjustments"]
        assert adjustment["signedAmountCents"] == delta
    assert_error(w.call("m0", "PUT", path, dict(edit, version=3)), "BUSINESS_CONFLICT")
    assert review(w, path, 3, "reset")["checkedStatus"] == "pending"
    assert not w.sql("SELECT * FROM wage_adjustments")
    assert not w.sql("SELECT * FROM work_entries")


def test_stale_manager_cannot_overwrite_rejection_revision_or_approval(client, monkeypatch):
    w = M4World(client, monkeypatch)
    source = w.enter()
    submitted = w.business(source)
    path = "/business-entries/" + submitted["id"]
    body = w.business_body(source, source, submitted["fileIds"][0], version=1, amount=5555, reason="核对更正")
    assert review(w, path, 1, "reject")["rejectedAt"]
    assert_error(w.call("m0", "PUT", path, body), "VERSION_CONFLICT")
    revised = entry(w.call("m0", "PUT", path, dict(body, version=2)))
    assert revised["checkedStatus"] == "pending" and not revised["rejectedAt"]
    assert revised["submitterId"] == "e0" and revised["reviewOnBehalfOfEmployeeId"] is None
    assert_error(w.call("m1", "PUT", path, dict(body, version=2)), "VERSION_CONFLICT")
    review(w, path, 3, "confirm")
    assert_error(w.call("m0", "PUT", path, dict(body, version=3)), "VERSION_CONFLICT")
    row, = w.sql("SELECT checked_status,amount_cents,version FROM business_entries")
    assert row == {"checked_status": "confirmed", "amount_cents": 5555, "version": 4}


def test_delegated_notifications_identify_the_employees_for_refunds_and_salary(client, monkeypatch):
    messages = []

    def capture(conn, settings, **event):
        messages.append((event["kind"], event["messages"][0]["markdown"]["content"]))

    monkeypatch.setattr(wecom, "queue_event", capture)
    w = M4World(client, monkeypatch)
    source = w.schedule()
    path, body = draft(w, source, "refund")
    entry(w.call("m0", "PUT", path, body))
    body.pop("reviewOnBehalfOfEmployeeId")
    entry(w.call("m1", "PUT", path, dict(body, version=1, amountCents=4500)))
    path, body = draft(w, source, "salaryTransfer")
    entry(w.call("m0", "PUT", path, body))
    review(w, path, 1, "confirm")
    review(w, path, 2, "reset")
    assert [kind for kind, _ in messages] == ["refund", "refund_update"] + ["salary_transfer"] * 3
    for kind, text in messages:
        assert "m0" not in text and "m1" not in text and body["reason"] not in text
        if kind == "salary_transfer":
            assert "发起人：e0 +30.25" in text and "对方：e1 -30.25" in text
        else:
            assert "员工：e0" in text
