"""Employee-only picker: a minimal, bounded exception to unpublished rosters."""
from uuid import uuid4

import pytest

from m2_helpers import assert_error
from m3_helpers import M3World


def world_with_history(client, monkeypatch):
    world = M3World(client, monkeypatch)
    world.at("2026-12-02T13:10:00+08:00")
    source = world.enter("e0", ["A", "B"], slot="afternoon")
    recent = world.schedule("e2", slot="morning")
    repeated = world.schedule("e1", date="2026-12-01", slot="overnight")
    world.schedule("e1", date="2026-12-01", slot="evening")
    outside = world.schedule("e3", date="2026-12-01", slot="afternoon")
    return world, source, recent, repeated, outside


def candidates(world, source, actor="e0", shop="A", entry_id=None):
    path = f"/shifts/{source['id']}/business-targets?shopId={shop}&date=2026-12-02"
    return world.call(actor, "GET", path + (f"&entryId={entry_id}" if entry_id else ""))


def draft(world, source, target, shop="A"):
    entry_id = uuid4().hex
    upload = world.upload("e0", "business-entries", shift=source, shop=shop, entry_id=entry_id)
    assert upload.status_code == 201, upload.text
    body = world.business_body(source, target, upload.json()["fileId"], shop=shop, mode="recent")
    body.update(targetEmployeeId=target["employeeId"])
    body.pop("occurredAt")
    return entry_id, body


def test_three_shifts_before_dedup_excludes_future_cancelled_and_other_shops(client, monkeypatch):
    w, source, recent, repeated, outside = world_with_history(client, monkeypatch)
    w.legacy_schedule("e4", slot="afternoon")  # simultaneous is not before this shift
    w.schedule("e5", slot="evening")
    w.schedule("e6", ["C"], slot="morning")
    cancelled = w.legacy_schedule("e7", slot="morning")
    w.sql("UPDATE schedules SET status='cancelled' WHERE id=?", (cancelled["id"],))
    result = candidates(w, source)
    assert result.status_code == 200, result.text
    assert result.json()["recentEmployeeTargets"] == [
        {"employeeId": row["employeeId"], "employeeName": row["employeeName"], "targetShiftId": row["id"]}
        for row in [source, recent, repeated]
    ]
    assert all(row["employeeId"] != outside["employeeId"] for row in result.json()["recentEmployeeTargets"])
    # The exception does not publish the week or expose other employees in old date/window APIs.
    assert all(row["employeeId"] == "e0" for row in result.json()["dateShifts"])
    assert w.call("e0", "GET", f"/schedules/public-week?date={w.date}").json()["items"] == []
    assert w.call("e0", "GET", "/shift-changes/colleagues/e1/shifts").json()["items"] == []


def test_candidate_visibility_requires_own_source_and_exact_shop_checkin(client, monkeypatch):
    w, source, _, _, _ = world_with_history(client, monkeypatch)
    assert_error(candidates(w, source, actor="e4"), "SHOP_WINDOW_FORBIDDEN", 403)
    w.sql("DELETE FROM work_entries WHERE shift_id=? AND shop_id='B'", (source["id"],))
    assert candidates(w, source, shop="B").json()["recentEmployeeTargets"] == []
    assert candidates(w, source).json()["recentEmployeeTargets"]
    entry_id, body = draft(w, source, source, shop="B")
    assert_error(w.call("e0", "PUT", f"/business-entries/{entry_id}", body), "BUSINESS_CONFLICT")


@pytest.mark.parametrize("kind", ["refund", "transfer", "usedDeposit", "deposit", "cost", "afterSales"])
def test_recent_employee_save_keeps_source_target_money_and_first_time(client, monkeypatch, kind):
    w, source, recent, _, _ = world_with_history(client, monkeypatch)
    entry_id, body = draft(w, source, recent)
    body["type"] = kind
    key = uuid4().hex
    saved = w.call("e0", "PUT", f"/business-entries/{entry_id}", body, key)
    assert saved.status_code == 200, saved.text
    entry = saved.json()["entry"]
    assert (entry["sourceShiftId"], entry["targetShiftId"], entry["submitterId"]) == (source["id"], recent["id"], "e0")
    assert entry["amountCents"] == 3025 and entry["attributionMode"] == "recent"
    assert entry["occurredAt"] == entry["firstSubmittedAt"]
    assert w.call("e0", "PUT", f"/business-entries/{entry_id}", body, key).json() == saved.json()
    assert len(w.sql("SELECT * FROM business_entries")) == 1
    assert w.call("e2", "GET", f"/business-entries/files/{entry['fileIds'][0]}").status_code == 200
    assert_error(w.call("e2", "PUT", f"/business-entries/{entry_id}", {**body, "version": 1, "reason": "他人代改"}), "FORBIDDEN", 403)
    assert_error(w.call("e0", "PUT", f"/business-entries/{entry_id}", body), "VERSION_CONFLICT")


def test_recent_save_rejects_out_of_window_cross_shop_employee_mismatch_and_mode_mix(client, monkeypatch):
    w, source, recent, _, outside = world_with_history(client, monkeypatch)
    entry_id, body = draft(w, source, recent)
    for target in [outside, w.schedule("e4", ["C"], slot="morning"), w.schedule("e5", slot="evening")]:
        assert_error(w.call("e0", "PUT", f"/business-entries/{entry_id}",
                            {**body, "targetShiftId": target["id"], "targetEmployeeId": target["employeeId"]}), "BUSINESS_CONFLICT")
    assert_error(w.call("e0", "PUT", f"/business-entries/{entry_id}", {**body, "targetEmployeeId": "e3"}), "BUSINESS_CONFLICT")
    for mode in ["manual", "window"]:
        assert_error(w.call("e0", "PUT", f"/business-entries/{entry_id}", {**body, "attributionMode": mode}), "FORBIDDEN", 403)
    assert w.sql("SELECT * FROM business_entries") == []


def test_roster_refresh_retains_saved_target_and_retry_but_rejects_new_stale_target(client, monkeypatch):
    w, source, _, repeated, _ = world_with_history(client, monkeypatch)
    entry_id, body = draft(w, source, repeated)
    key = uuid4().hex
    saved = w.call("e0", "PUT", f"/business-entries/{entry_id}", body, key)
    assert saved.status_code == 200, saved.text
    first = saved.json()["entry"]
    # Add 3 nearer morning assignments; old target is now outside the fresh window.
    for actor in ["e3", "e4", "e5"]:
        w.legacy_schedule(actor, slot="morning")
    assert repeated["id"] not in [r["targetShiftId"] for r in candidates(w, source).json()["recentEmployeeTargets"]]
    assert repeated["id"] in [r["targetShiftId"] for r in candidates(w, source, entry_id=entry_id).json()["recentEmployeeTargets"]]
    assert w.call("e0", "PUT", f"/business-entries/{entry_id}", body, key).json() == saved.json()
    new_id, stale_body = draft(w, source, repeated)
    assert_error(w.call("e0", "PUT", f"/business-entries/{new_id}", stale_body), "BUSINESS_CONFLICT")
    edited = {**body, "version": 1, "reason": "补充说明", "note": "保留原员工"}
    update = w.call("e0", "PUT", f"/business-entries/{entry_id}", edited)
    assert update.status_code == 200, update.text
    assert update.json()["entry"]["firstSubmittedAt"] == first["firstSubmittedAt"]
    assert update.json()["entry"]["targetShiftId"] == repeated["id"]
    w.at(w.now + 86400)
    assert_error(w.call("e0", "PUT", f"/business-entries/{entry_id}", {**edited, "version": 2}), "ARTIFACT_EDIT_EXPIRED", 403)
