"""Per-shop attendance lifecycle through real HTTP, image uploads and SQLite."""
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest

from m3_helpers import M3World, assert_error, assert_private


def checkout(world, shift, shops=None, *, actor="e0", key=None):
    return world.call(actor, "POST", "/handoff/check-out",
                      {"shiftId": shift["id"], "shopIds": shops if shops is not None else shift["shopIds"]}, key)


def workspace(world):
    response = world.call("e0", "GET", "/handoff/workspace")
    assert response.status_code == 200, response.text
    return response.json()["shifts"]


def test_saved_proof_required_per_shop_in_both_directions_and_batch_is_atomic(client, monkeypatch):
    w = M3World(client, monkeypatch)
    shift = w.schedule(shops=["A", "B"])
    assert not workspace(w)[0]["canStartWork"]
    draft = w.upload("e0", "proofs", shift=shift).json()["fileId"]
    assert_error(w.checkin(shift, shops=["A"]), "PROOF_CONFLICT")
    assert_error(checkout(w, shift), "WORK_ENTRY_OUT_OF_WINDOW")
    assert_error(w.call("e0", "POST", "/proofs/save-batch", w.proof_body(shift, draft, phase="end")), "PROOF_CONFLICT")
    w.proof(shift)
    assert workspace(w)[0]["canStartWork"]
    assert_error(w.checkin(shift), "PROOF_CONFLICT")
    assert not w.sql("SELECT * FROM work_entries")
    assert w.checkin(shift, shops=["A"]).status_code == 200
    assert not workspace(w)[0]["canStartWork"]
    assert_error(w.upload("e0", "proofs", shift=shift, shop="B", phase="end"), "PROOF_CONFLICT")
    assert w.upload("e0", "proofs", shift=shift, phase="end").status_code == 201
    assert_error(checkout(w, shift, ["A"]), "PROOF_CONFLICT")
    w.proof(shift, phase="end")
    assert_error(checkout(w, shift), "WORK_ENTRY_OUT_OF_WINDOW")
    w.proof(shift, shop="B")
    assert w.checkin(shift, shops=["B"]).status_code == 200
    assert_error(checkout(w, shift), "PROOF_CONFLICT")
    assert not w.sql("SELECT * FROM work_entries WHERE exited_at IS NOT NULL")
    assert not w.sql("SELECT * FROM audit_logs WHERE action='handoff.check-out'")
    first = checkout(w, shift, ["A"]).json()
    assert_private(first)
    assert first["checkedOutShopIds"] == ["A"]
    assert [c["checkedOut"] for c in first["shift"]["shopCheckins"]] == [True, False]
    w.at(w.now + 60)
    w.proof(shift, shop="B", phase="end")
    completed = checkout(w, shift).json()
    assert completed["checkedOutShopIds"] == ["A", "B"]
    assert [c["exitedAt"] for c in completed["shift"]["shopCheckins"]] == [
        "2026-12-02T06:10:00+08:00", "2026-12-02T06:11:00+08:00",
    ]
    assert workspace(w)[0]["startedShopIds"] == ["A", "B"]
    for actor in ("m0", "e0"):
        item = w.call(actor, "GET", f"/schedules?date={w.date}").json()["items"][0]
        assert item["shopCheckins"] == completed["shift"]["shopCheckins"]
    records = w.call("e0", "GET", f"/handoff/records?date={w.date}").json()
    assert records["bundles"][0]["shift"]["shopCheckins"] == completed["shift"]["shopCheckins"]


def test_checkout_is_idempotent_audited_and_revalidates_access(client, monkeypatch):
    w = M3World(client, monkeypatch)
    shift = w.schedule()
    w.proof(shift)
    key = uuid4().hex
    assert w.checkin(shift, key=key).status_code == 200
    w.proof(shift, phase="end")
    assert_error(checkout(w, shift, key=key), "VERSION_CONFLICT")
    for other in ("m0", "e1"):
        assert_error(checkout(w, shift, actor=other), "FORBIDDEN", 403)
    for shops in ([], ["A", "A"], ["B"]):
        assert_error(checkout(w, shift, shops), "VALIDATION_ERROR", 422)
    w.at(w.now + 600)
    receipt = uuid4().hex
    with ThreadPoolExecutor(max_workers=2) as workers:
        attempts = [workers.submit(checkout, w, shift, key=receipt) for _ in range(2)]
        results = [attempt.result(timeout=10) for attempt in attempts]
    assert all(response.status_code == 200 for response in results)
    assert results[0].json() == results[1].json()
    w.at(w.now + 600)
    assert checkout(w, shift).json() == results[0].json()
    assert len(w.sql("SELECT id FROM work_entries")) == 1
    assert len(w.sql("SELECT * FROM audit_logs WHERE action='handoff.check-out' AND ip IS NOT NULL")) == 1
    assert len(w.sql("SELECT * FROM schedule_history WHERE action='check-out'")) == 1
    history = w.call("e0", "GET", f"/schedules/history?date={w.date}").json()["items"]
    record = next(item for item in history if item["action"] == "check-out")
    assert record["before"]["shopCheckins"][0]["exitedAt"] is None
    assert record["after"]["shopCheckins"][0]["exitedAt"] == "2026-12-02T06:20:00+08:00"
    w.sql("UPDATE schedules SET status='cancelled' WHERE id=?", (shift["id"],))
    assert_error(checkout(w, shift, key=receipt), "WORK_ENTRY_OUT_OF_WINDOW")


@pytest.mark.parametrize("slot,started", [("evening", "19:00"), ("overnight", "23:20")])
def test_yesterday_remains_available_for_late_proof_and_exit(client, monkeypatch, slot, started):
    w = M3World(client, monkeypatch)
    w.at(f"2026-12-01T{started}:00+08:00")
    shift = w.schedule(date="2026-12-01", slot=slot)
    w.proof(shift)
    assert w.checkin(shift).status_code == 200
    w.at("2026-12-02T09:20:00+08:00")
    assert [s["id"] for s in workspace(w)] == [shift["id"]]
    w.proof(shift, phase="end")
    assert checkout(w, shift).status_code == 200
    assert workspace(w)[0]["shopCheckins"][0]["checkedOut"]
    w.at("2026-12-03T00:00:00+08:00")
    assert workspace(w) == []


def test_checkout_preserves_legacy_attendance_edits_and_other_stores(client, monkeypatch):
    w = M3World(client, monkeypatch)
    shift = w.enter(shops=["A", "B"])
    entry = w.business(shift)
    unfinished = uuid4().hex
    file_id = w.upload("e0", "business-entries", shift=shift, entry_id=unfinished).json()["fileId"]
    end = w.proof(shift, phase="end")
    assert checkout(w, shift, ["A"]).status_code == 200
    # A missing start proof may be filled in later. Existing versions remain editable.
    w.proof(shift)
    edit = w.proof_body(shift, end["mainFileId"], phase="end", version=1, reason="补充说明")
    assert w.call("e0", "POST", "/proofs/save-batch", edit).status_code == 200
    assert_error(w.upload("e0", "business-entries", shift=shift, entry_id=uuid4().hex), "BUSINESS_CONFLICT")
    assert_error(w.call("e0", "PUT", f"/business-entries/{unfinished}",
                        w.business_body(shift, shift, file_id)), "BUSINESS_CONFLICT")
    edit = w.business_body(shift, shift, entry["fileIds"][0], version=1, amount=3050, reason="金额更正")
    assert w.call("e0", "PUT", f"/business-entries/{entry['id']}", edit).status_code == 200
    assert w.business(shift, shop="B")["shopId"] == "B"
    assert w.business(shift, actor="m0")["submitterId"] == "m0"


def test_start_proof_cannot_use_another_employees_draft_after_reassignment(client, monkeypatch):
    w = M3World(client, monkeypatch)
    shift = w.schedule()
    draft = w.upload("e0", "proofs", shift=shift).json()["fileId"]
    w.sql("UPDATE schedules SET employee_id='e1' WHERE id=?", (shift["id"],))
    body = w.proof_body(shift, draft)
    for actor in ("e0", "e1"):
        assert_error(w.call(actor, "POST", "/proofs/save-batch", body), "FORBIDDEN", 403)
    assert_error(w.checkin(shift, actor="e1"), "PROOF_CONFLICT")
    assert not w.sql("SELECT * FROM work_entries")
