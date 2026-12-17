"""Exercise supplementary business submissions through the employee HTTP API."""
from uuid import uuid4

from m3_helpers import M3World, assert_error, image_bytes
from m4_helpers import M4World


def checkout(w, shift):
    result = w.call("e0", "POST", "/handoff/check-out", {"shiftId": shift["id"], "shopIds": ["A"]})
    assert result.status_code == 200, result.text


def upload(w, shift, entry_id, *, actor="e0", shop="A"):
    return w.client.post(
        "/api/v1/business-entries/upload", headers=w.headers[actor],
        data={"entryId": entry_id, "sourceShiftId": shift["id"], "shopId": shop, "isAfterShiftSupplement": "true"},
        files={"file": ("order.png", image_bytes(), "image/png")},
    )


def draft(w, shift):
    entry_id = uuid4().hex
    result = upload(w, shift, entry_id)
    assert result.status_code == 201, result.text
    return "/business-entries/" + entry_id, {
        "version": 0, "sourceShiftId": shift["id"], "shopId": "A", "type": "cost",
        "attributionMode": "recent", "targetShiftId": shift["id"], "targetEmployeeId": "e0",
        "amountCents": 1250, "fileIds": [result.json()["fileId"]], "isAfterShiftSupplement": True,
    }


def test_supplement_requires_own_checkout_in_the_selected_shop_on_upload_and_save(client, monkeypatch):
    w = M3World(client, monkeypatch)
    shift = w.schedule(shops=["A", "B"])
    w.proof(shift)
    assert w.checkin(shift, shops=["A"]).status_code == 200
    w.proof(shift, phase="end")
    assert_error(upload(w, shift, uuid4().hex), "BUSINESS_CONFLICT")
    checkout(w, shift)
    assert_error(upload(w, shift, uuid4().hex, shop="B"), "BUSINESS_CONFLICT")
    path, body = draft(w, shift)
    for actor in ("m0", "e1"):
        assert_error(upload(w, shift, uuid4().hex, actor=actor), "FORBIDDEN", 403)
        assert_error(w.call(actor, "PUT", path, body), "FORBIDDEN", 403)
    assert_error(w.call("e0", "PUT", path, dict(body, shopId="B")), "BUSINESS_CONFLICT")
    assert_error(w.call("e0", "PUT", path, dict(body, isAfterShiftSupplement=False)), "BUSINESS_CONFLICT")
    for changes in (dict(type="afterSales"), dict(fileIds=[]), dict(attributionMode="manual")):
        assert_error(w.call("e0", "PUT", path, {**body, **changes}), "VALIDATION_ERROR", 422)
    assert not w.sql("SELECT id FROM business_entries")
    assert w.business(shift, shop="B")["isAfterShiftSupplement"] is False


def test_same_second_checkout_does_not_relabel_existing_business_or_reset_edit_window(client, monkeypatch):
    w = M3World(client, monkeypatch)
    shift = w.enter(shops=["A", "B"])
    original = w.business(shift)
    w.proof(shift, phase="end")
    checkout(w, shift)
    expected = {original["id"]: False}
    for kind in ("refund", "transfer", "usedDeposit", "deposit", "cost"):
        path, body = draft(w, shift)
        body["type"] = kind
        key = uuid4().hex
        result = w.call("e0", "PUT", path, body, key)
        assert result.status_code == 200, result.text
        entry = result.json()["entry"]
        assert entry["firstSubmittedAt"] == original["firstSubmittedAt"]
        assert entry["isAfterShiftSupplement"] and entry["history"][0]["after"]["isAfterShiftSupplement"]
        assert entry["checkedStatus"] == "pending" and entry["canEdit"] and entry["canWithdraw"]
        assert w.call("e0", "PUT", path, body, key).json() == result.json()
        assert_error(w.call("e0", "PUT", path, dict(body, isAfterShiftSupplement=False), key), "VERSION_CONFLICT")
        expected[entry["id"]] = True

    edit = dict(body, amountCents=2010, version=1, reason="成本更正")
    assert_error(w.call("e0", "PUT", path, edit), "BUSINESS_CONFLICT")
    edit.pop("isAfterShiftSupplement")
    for changes in (dict(type="afterSales"), dict(shopId="B")):
        assert_error(w.call("e0", "PUT", path, {**edit, **changes}), "VALIDATION_ERROR", 422)
    w.at(w.now + 600)
    changed = w.call("e0", "PUT", path, edit).json()["entry"]
    assert changed["isAfterShiftSupplement"] and changed["amountCents"] == 2010
    assert changed["editExpiresAt"] == entry["editExpiresAt"]
    voided = w.call("e0", "POST", path + "/withdraw", {"version": 2, "reason": "重复提交"}).json()["entry"]
    assert voided["isAfterShiftSupplement"] and voided["withdrawnAt"]
    items = w.call("e0", "GET", f"/shifts/{shift['id']}/business-entries").json()["items"]
    records = w.call("e0", "GET", f"/handoff/records?date={w.date}&shopId=A").json()
    for entries in (items, records["bundles"][0]["businessEntries"]):
        assert {item["id"]: item["isAfterShiftSupplement"] for item in entries} == expected


def test_ordinary_supplement_requires_review_and_invalidates_frozen_payroll(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    checkout(w, shift)
    assert w.snapshot(shift).status_code == 201
    path, body = draft(w, shift)
    assert w.call("e0", "PUT", path, body).status_code == 200
    detail = w.call("m0", "GET", f"/shifts/{shift['id']}/review").json()
    assert not detail["ready"] and detail["businessEntries"][0]["isAfterShiftSupplement"]
    assert w.payroll(shift)["stale"]
    review = {"version": 1, "action": "confirm", "reason": "复核补交成本"}
    approved = w.call("m0", "POST", path + "/review", review).json()["entry"]
    assert approved["isAfterShiftSupplement"] and approved["checkedStatus"] == "confirmed"
    assert w.snapshot(shift).status_code == 201
    assert not w.payroll(shift)["stale"]
    body.pop("isAfterShiftSupplement")
    edit = dict(body, version=approved["version"], amountCents=2400, reason="成本更正")
    revised = w.call("e0", "PUT", path, edit).json()["entry"]
    assert revised["isAfterShiftSupplement"] and revised["checkedStatus"] == "pending"
    assert w.payroll(shift)["stale"]


def test_late_supplement_uses_the_original_shops_recent_targets_and_own_edit_deadline(client, monkeypatch):
    w = M3World(client, monkeypatch)
    peer = w.schedule("e1", date="2026-12-01", slot="evening")
    shift = w.enter()
    w.proof(shift, phase="end")
    checkout(w, shift)
    w.at(w.now + 25 * 3600)
    later = w.schedule("e2", date="2026-12-03", slot="morning")
    path, body = draft(w, shift)
    invalid = dict(body, targetEmployeeId="e2", targetShiftId=later["id"])
    assert_error(w.call("e0", "PUT", path, invalid), "BUSINESS_CONFLICT")
    body.update(targetEmployeeId="e1", targetShiftId=peer["id"])
    saved = w.call("e0", "PUT", path, body).json()["entry"]
    assert saved["sourceShiftId"] == shift["id"] and saved["targetShiftId"] == peer["id"]
    assert saved["canEdit"] and saved["editExpiresAt"] == "2026-12-04T07:10:00+08:00"
    w.at(w.now + 24 * 3600)
    body.pop("isAfterShiftSupplement")
    edit = dict(body, version=1, reason="修订")
    assert_error(w.call("e0", "PUT", path, edit), "ARTIFACT_EDIT_EXPIRED", 403)


def test_after_shift_salary_transfer_only_changes_two_wages_on_confirmation(client, monkeypatch):
    w = M4World(client, monkeypatch)
    shift = w.ready()
    checkout(w, shift)
    path, body = draft(w, shift)
    body.pop("targetShiftId")
    body.update(type="salaryTransfer", attributionMode="employee", targetEmployeeId="e1", salaryDirection="senderPlus")
    saved = w.call("e0", "PUT", path, body).json()["entry"]
    assert saved["isAfterShiftSupplement"] and saved["salaryPeer"]["employeeId"] == "e1"
    assert not w.sql("SELECT * FROM wage_adjustments")
    review = {"version": 1, "action": "confirm", "reason": "确认换号调薪"}
    approved = w.call("m0", "POST", path + "/review", review).json()["entry"]
    assert approved["isAfterShiftSupplement"] and not approved["canEdit"]
    for employee, amount in (("e0", 1250), ("e1", -1250)):
        adjustment, = w.wage_detail(employee)["adjustments"]
        assert adjustment["signedAmountCents"] == amount and adjustment["date"] == shift["date"]
