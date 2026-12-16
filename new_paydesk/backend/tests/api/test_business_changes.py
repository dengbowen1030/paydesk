"""Exercise the actual business endpoints against the per-test SQLite database."""
from concurrent.futures import ThreadPoolExecutor
import json
from threading import Barrier
from uuid import uuid4

from m3_business_scenarios import _body, _checkin, _save, _upload, _world
from m3_helpers import assert_error


def _transfer(world, source, peer, actor="e0"):
    identifier = uuid4().hex
    uploaded = _upload(world, source, identifier, actor)
    assert uploaded.status_code == 201, uploaded.text
    return "/business-entries/" + identifier, _body(
        source, peer, uploaded.json()["fileId"], amountCents=1300, type="salaryTransfer",
        attributionMode="recent", salaryDirection="senderPlus", targetEmployeeId=peer["employeeId"],
    )


def _entry(response):
    assert response.status_code == 200, response.text
    return response.json()["entry"]


def test_direct_transfer_candidates_and_revalidation_do_not_depend_on_rosters(client, monkeypatch):
    w = _world(client, monkeypatch)
    source = w.schedule()
    w.sql("UPDATE users SET status='disabled' WHERE id='e3'")
    w.sql("UPDATE users SET status='pending' WHERE id='e4'")
    options = f"/shifts/{source['id']}/business-targets?shopId=A&date={w.date}"
    peers = w.call("e0", "GET", options).json()["salaryEmployeeTargets"]
    assert all(set(peer) == {"employeeId", "employeeName"} for peer in peers)
    by_id = {peer["employeeId"]: peer for peer in peers}
    assert set(by_id) == {"e1", "e2", "e5", "e6", "e7"}
    assert w.call("e1", "GET", options).status_code == 403

    path, body = _transfer(w, source, source)
    body.pop("targetShiftId")
    body.update(attributionMode="employee", targetEmployeeId="e1")
    assert_error(w.call("e0", "PUT", path, body), "BUSINESS_CONFLICT")
    _checkin(w, source)
    for peer_id in ("e0", "e3", "e4", "m0", "unknown", None):
        assert_error(w.call("e0", "PUT", path, dict(body, targetEmployeeId=peer_id)), "VALIDATION_ERROR", 422)
    for override in (dict(targetShiftId=source["id"]), dict(type="refund", salaryDirection=None),
                     dict(type="refund", salaryDirection=None, attributionMode="recent")):
        assert_error(w.call("e0", "PUT", path, {**body, **override}), "VALIDATION_ERROR", 422)

    saved = _entry(w.call("e0", "PUT", path, body))
    assert saved["salaryPeer"] == by_id["e1"]
    assert saved["targetShiftId"] == saved["sourceShiftId"] == source["id"]
    assert saved["attributionMode"] == "employee"
    records = f"/handoff/records?date={w.date}&shopId=A"
    assert w.call("e1", "GET", records).json()["bundles"][0]["businessEntries"][0]["canEdit"] is False
    revised = _entry(w.call("e0", "PUT", path, dict(body, version=1, targetEmployeeId="e2", reason="改选同事")))
    assert revised["history"][0]["before"]["salaryPeer"] == by_id["e1"]
    assert revised["history"][0]["after"]["salaryPeer"] == by_id["e2"]
    assert w.call("e1", "GET", records).status_code == 403
    assert w.call("e2", "GET", records).json()["bundles"][0]["businessEntries"][0]["id"] == saved["id"]
    assert not w.sql("SELECT * FROM wage_adjustments")

    w.sql("UPDATE users SET status='disabled' WHERE id='e2'")
    approval = {"action": "confirm", "version": revised["version"], "reason": "整笔核对"}
    assert_error(w.call("m0", "POST", path + "/review", approval), "REVIEW_CONFLICT")
    assert not w.sql("SELECT * FROM salary_transfer_postings")
    assert w.sql("SELECT checked_status FROM business_entries") == [{"checked_status": "pending"}]
    assert w.sql("SELECT employee_id FROM schedules") == [{"employee_id": "e0"}]


def test_withdraw_keeps_history_and_images_and_cannot_be_reopened(client, monkeypatch):
    world = _world(client, monkeypatch)
    source = world.schedule()
    peer = world.schedule("e1", date="2026-12-01", slot="evening")
    entry, saved = _save(world, source, peer)
    assert entry["canWithdraw"] and not entry["withdrawnAt"]
    path = "/business-entries/" + entry["id"]
    body = {"version": 1, "reason": "  重复提交  "}
    for user in ("e1", "m0"):
        assert_error(world.call(user, "POST", path + "/withdraw", body), "FORBIDDEN", 403)
    assert_error(world.call("e0", "POST", path + "/withdraw", dict(body, reason=" \t")), "VALIDATION_ERROR", 422)
    assert_error(world.call("e0", "POST", path + "/withdraw", dict(body, version=2)), "VERSION_CONFLICT")
    reason = {"version": 1, "action": "reject", "reason": "图片不清"}
    rejected = _entry(world.call("m0", "POST", path + "/review", reason))
    body["version"] = rejected["version"]
    world.now += 3600
    voided = _entry(world.call("e0", "POST", path + "/withdraw", body, "withdraw-once-request"))
    assert voided["version"] == 3 and voided["withdrawnAt"] == voided["updatedAt"]
    assert not voided["canEdit"] and not voided["canWithdraw"]
    assert voided["rejectionReason"] is None and voided["withdrawalReason"] == "重复提交"
    assert voided["history"][0]["after"]["withdrawalReason"] == "重复提交"
    assert voided["history"][0]["before"]["withdrawnAt"] is None
    assert voided["firstSubmittedAt"] == entry["firstSubmittedAt"]
    assert _entry(world.call("e0", "POST", path + "/withdraw", body, "withdraw-once-request")) == voided
    assert_error(world.call("e0", "POST", path + "/withdraw", dict(body, reason="不同"), "withdraw-once-request"),
                 "VERSION_CONFLICT")
    assert_error(world.call("e0", "POST", path + "/withdraw", dict(body, version=3)), "BUSINESS_CONFLICT")
    assert_error(world.call("m0", "POST", path + "/review", {"version": 3, "reason": "核对", "action": "confirm"}),
                 "REVIEW_CONFLICT")
    for actor in ("e0", "m0"):
        assert_error(world.call(actor, "PUT", path, dict(saved, version=3, reason="重新提交")), "BUSINESS_CONFLICT")
        assert_error(_upload(world, source, entry["id"], actor), "BUSINESS_CONFLICT")
    assert world.call("e0", "GET", "/business-entries/files/" + entry["fileIds"][0]).status_code == 200
    listing = world.call("e0", "GET", f"/shifts/{source['id']}/business-entries").json()
    assert listing["items"] == [voided]
    assert not world.sql("SELECT * FROM active_business_entries")
    assert not world.sql("SELECT * FROM business_rejections")
    logs = world.sql("SELECT reason,before_json,after_json FROM audit_logs WHERE action='business.withdraw'")
    assert len(logs) == 1 and logs[0]["reason"] == "重复提交"
    assert json.loads(logs[0]["before_json"])["rejectionReason"] == "图片不清"
    assert json.loads(logs[0]["after_json"])["withdrawnAt"] == voided["withdrawnAt"]


def test_withdraw_version_check_review_lock_and_expiry(client, monkeypatch):
    world = _world(client, monkeypatch)
    shift = world.schedule()
    entry, _ = _save(world, shift, shift)
    path = "/business-entries/" + entry["id"]
    request = {"version": 1, "reason": "金额错误"}
    _entry(world.call("m0", "POST", path + "/review", dict(request, action="confirm")))
    assert_error(world.call("e0", "POST", path + "/withdraw", request), "VERSION_CONFLICT")
    assert_error(world.call("e0", "POST", path + "/withdraw", dict(request, version=2)), "BUSINESS_CONFLICT")
    world.now += 86399
    _entry(world.call("m0", "POST", path + "/review", dict(request, version=2, action="reset")))
    world.now += 1
    assert_error(world.call("e0", "POST", path + "/withdraw", dict(request, version=3)),
                 "ARTIFACT_EDIT_EXPIRED", 403)
    item = world.call("e0", "GET", f"/shifts/{shift['id']}/business-entries").json()["items"][0]
    assert not item["canWithdraw"] and not item["canEdit"] and item["withdrawnAt"] is None


def test_withdraw_and_review_compete_for_one_version(client, monkeypatch):
    world = _world(client, monkeypatch)
    source = world.schedule()
    entry, _ = _save(world, source, source)
    path = "/business-entries/" + entry["id"]
    barrier = Barrier(2)

    def write(action):
        body = {"version": 1, "reason": "录入错误"}
        if action == "review":
            body["action"] = "confirm"
        barrier.wait(timeout=5)
        return world.call("m0" if action == "review" else "e0", "POST", path + "/" + action, body)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(write, ("review", "withdraw")))
    assert sorted(response.status_code for response in results) == [200, 409]
    row = world.sql("SELECT version,checked_status FROM business_entries")[0]
    assert row["version"] == 2
    assert (row["checked_status"] == "confirmed") != bool(world.sql("SELECT * FROM business_entry_changes"))


def test_transfer_direction_is_required_and_peer_must_be_recent_and_different(client, monkeypatch):
    world = _world(client, monkeypatch)
    source = world.schedule()
    peer = world.schedule("e1", date="2026-12-01", slot="evening")
    path, body = _transfer(world, source, peer)
    assert_error(world.call("e0", "PUT", path, body), "BUSINESS_CONFLICT")
    _checkin(world, source)
    for invalid in (
        {"amountCents": 0}, {"amountCents": -1300}, {"salaryDirection": None},
        {"salaryDirection": "bad"}, {"attributionMode": "manual"}, {"targetEmployeeId": None},
        {"type": "transfer"}, {"targetEmployeeId": "e0", "targetShiftId": source["id"]},
    ):
        assert_error(world.call("e0", "PUT", path, {**body, **invalid}), "VALIDATION_ERROR", 422)
    manager_path, manager_body = _transfer(world, source, peer, "m0")
    assert_error(world.call("m0", "PUT", manager_path, manager_body), "FORBIDDEN", 403)
    assert_error(world.call("e0", "PUT", path, dict(body, targetEmployeeId="e2")), "BUSINESS_CONFLICT")
    assert not world.sql("SELECT * FROM business_entries")
    created = _entry(world.call("e0", "PUT", path, body, "pair-creation-request"))
    assert created["salaryDirection"] == "senderPlus" and created["amountCents"] == 1300
    assert created["typeLabel"] == "换号调薪" and created["checkedStatus"] == "pending"
    assert created["sourceShift"]["employeeId"] == "e0" and created["targetShift"]["employeeId"] == "e1"
    assert _entry(world.call("e0", "PUT", path, body, "pair-creation-request")) == created
    assert_error(world.call("e0", "PUT", path, dict(body, salaryDirection="senderMinus"), "pair-creation-request"),
                 "VERSION_CONFLICT")
    peer_item = world.call("e1", "GET", f"/shifts/{peer['id']}/business-entries").json()["items"][0]
    assert peer_item["salaryDirection"] == "senderPlus" and not peer_item["canEdit"] and not peer_item["canWithdraw"]
    assert not world.sql("SELECT * FROM salary_transfer_postings")


def test_approved_transfer_is_read_only_until_whole_pair_is_reset(client, monkeypatch):
    world = _world(client, monkeypatch)
    source = world.enter()
    peer = world.schedule("e1", date="2026-12-01", slot="evening")
    path, body = _transfer(world, source, peer)
    created = _entry(world.call("e0", "PUT", path, body))
    decision = {"version": 1, "action": "confirm", "reason": "核对"}
    checked = _entry(world.call("m0", "POST", path + "/review", decision))
    assert not checked["canEdit"] and not checked["canWithdraw"]
    revision = dict(body, version=2, reason="写反", salaryDirection="senderMinus")
    for actor in ("e0", "m0"):
        assert_error(world.call(actor, "PUT", path, revision), "BUSINESS_CONFLICT")
        assert_error(_upload(world, source, created["id"], actor), "BUSINESS_CONFLICT")
    assert_error(world.call("e0", "POST", path + "/withdraw", {"version": 2, "reason": "误填"}), "BUSINESS_CONFLICT")
    assert len(world.sql("SELECT * FROM wage_adjustments")) == 2
    _entry(world.call("m0", "POST", path + "/review", dict(decision, version=2, action="reset")))
    withdrawn = _entry(world.call("e0", "POST", path + "/withdraw", {"version": 3, "reason": "误填"}))
    assert withdrawn["withdrawnAt"] and not world.sql("SELECT * FROM wage_adjustments")
    assert_error(world.call("m0", "POST", path + "/review", dict(decision, version=4)), "REVIEW_CONFLICT")
    assert len(world.sql("SELECT * FROM salary_transfer_postings WHERE reversed_at IS NOT NULL")) == 1


def test_transfer_revision_keeps_frozen_peer_but_blocks_new_stale_target_and_cross_type(client, monkeypatch):
    world = _world(client, monkeypatch)
    source = world.enter()
    peer = world.schedule("e1", date="2026-11-30", slot="evening")
    path, body = _transfer(world, source, peer)
    _entry(world.call("e0", "PUT", path, body))
    for i, slot in enumerate(["morning", "afternoon", "evening"], start=2):
        world.schedule(f"e{i}", date="2026-12-01", slot=slot)
    second, request = _transfer(world, source, peer)
    assert_error(world.call("e0", "PUT", second, request), "BUSINESS_CONFLICT")
    ordinary = _entry(world.call("e0", "PUT", second, dict(request, type="refund", salaryDirection=None,
                                                            targetShiftId=source["id"], targetEmployeeId="e0")))
    assert_error(world.call("e0", "PUT", second, dict(request, version=ordinary["version"], reason="修改类型")),
                 "VALIDATION_ERROR", 422)
    revision = dict(body, version=1, reason="方向写反了", salaryDirection="senderMinus")
    assert_error(world.call("e0", "PUT", path, dict(revision, type="refund", salaryDirection=None)),
                 "VALIDATION_ERROR", 422)
    world.sql("UPDATE work_entries SET exited_at=? WHERE shift_id=?", (world.now, source["id"]))
    assert_error(world.call("e0", "PUT", "/business-entries/" + uuid4().hex, request), "BUSINESS_CONFLICT")
    revised = _entry(world.call("e0", "PUT", path, revision))
    assert revised["history"][0]["before"]["salaryDirection"] == "senderPlus"
    assert revised["history"][0]["after"]["salaryDirection"] == "senderMinus"
    voided = _entry(world.call("e0", "POST", path + "/withdraw", {"version": 2, "reason": "原单无需调薪"}))
    assert voided["salaryDirection"] == "senderMinus" and voided["withdrawnAt"]
    assert not world.sql("SELECT * FROM salary_transfer_postings")
    assert not world.sql("PRAGMA foreign_key_check")
