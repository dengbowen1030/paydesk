"""Business acceptance scenarios, imported by the M3-R2 acceptance suite."""
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
from threading import Barrier
from uuid import uuid4

from PIL import Image

from m2_helpers import M2World, assert_error, assert_private


def _world(client, monkeypatch):
    world = M2World(client, employees=8)
    world.date = "2026-12-02"
    world.clock = [int(datetime.fromisoformat("2026-12-02T07:00:00+08:00").timestamp())]
    from app.services import m3_common
    monkeypatch.setattr(m3_common, "now_epoch", lambda: world.clock[0])
    from app.services.public_weeks import week_range
    world.sql("INSERT INTO schedule_public_weeks VALUES(?,?,?)",(week_range(world.date)[0],world.clock[0],"m0"))
    return world


def _png(color="blue"):
    data = BytesIO()
    Image.new("RGB", (12, 8), color).save(data, "PNG")
    return data.getvalue()


def _upload(world, source, entry_id, actor="e0", color="blue", shop="A"):
    return world.client.post("/api/v1/business-entries/upload", headers=world.headers[actor],
                             data={"entryId": entry_id, "sourceShiftId": source["id"], "shopId": shop},
                             files={"file": ("untrusted.txt", _png(color), "text/plain")})


def _body(source, target, file_id, **overrides):
    return {"version": 0, "sourceShiftId": source["id"], "shopId": "A", "type": "refund",
            "amountCents": 3025, "occurredAt": "2026-12-02T06:30:00+08:00", "attributionMode": "manual",
            "targetShiftId": target["id"], "fileIds": [file_id], "note": "代录", **overrides}


def _save(world, source, target, actor="e0", **overrides):
    entry_id = uuid4().hex
    upload = _upload(world, source, entry_id, actor)
    assert upload.status_code == 201, upload.text
    body = _body(source, target, upload.json()["fileId"], **overrides)
    response = world.call(actor, "PUT", f"/business-entries/{entry_id}", body)
    assert response.status_code == 200, response.text
    return response.json()["entry"], body


def _checkin(world, shift, shop="A"):
    response = world.call(shift["employeeId"], "POST", "/handoff/check-in",
                          {"shiftId": shift["id"], "shopIds": [shop]})
    assert response.status_code == 200, response.text


def _evict(world, actor="e0"):
    for employee in [f"e{i}" for i in range(1, 6) if f"e{i}" != actor][:4]:
        existing = world.sql("SELECT id FROM schedules WHERE employee_id=? AND date=? AND slot='morning'", (employee, world.date))
        shift = {"id": existing[0]["id"], "employeeId": employee} if existing else world.schedule(employee)
        _checkin(world, shift)


def test_all_six_business_types_support_proxy_attribution_and_integer_cents(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target = world.schedule("e0"), world.schedule("e1")
    expected = {"refund": ("退款", "refund"), "transfer": ("转账", "transfer"),
                "usedDeposit": ("顾客用存款", "commission"), "deposit": ("顾客存款", "deposit"),
                "cost": ("成本", "cost"), "afterSales": ("售后", "afterSales")}
    ids = set()
    for kind, (label, module) in expected.items():
        entry, _ = _save(world, source, target, type=kind)
        ids.add(entry["id"])
        assert (entry["typeLabel"], entry["formulaModule"], entry["amountCents"]) == (label, module, 3025)
        assert type(entry["amountCents"]) is int and "amount" not in entry
        assert (entry["sourceShiftId"], entry["targetShiftId"], entry["submitterId"]) == (source["id"], target["id"], "e0")
        assert_private(entry)
    for actor, shift in (("e0", source), ("e1", target)):
        response = world.call(actor, "GET", f"/shifts/{shift['id']}/business-entries")
        assert response.status_code == 200, response.text
        assert {item["id"] for item in response.json()["items"]} == ids
    assert len(world.sql("SELECT * FROM business_entries WHERE amount_cents=3025")) == 6
    assert len(world.sql("SELECT * FROM business_versions")) == 6


def test_fifth_distinct_employee_revokes_unrelated_business_image_access(client, monkeypatch):
    world = _world(client, monkeypatch)
    peer, source, target = world.schedule("e0"), world.schedule("e1"), world.schedule("e2")
    _checkin(world, peer)
    entry, _ = _save(world, source, target, "e1")
    path = f"/business-entries/files/{entry['fileIds'][0]}"
    assert_error(world.call("e0", "GET", path), "SHOP_WINDOW_FORBIDDEN",403)
    listing = world.call("e0", "GET", f"/shifts/{source['id']}/business-entries")
    assert_error(listing,"SHOP_WINDOW_FORBIDDEN",403)
    _evict(world)
    assert_error(world.call("e0", "GET", path), "SHOP_WINDOW_FORBIDDEN", 403)


def test_evicted_submitter_can_still_read_own_business_and_images(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target = world.schedule("e0"), world.schedule("e1")
    _checkin(world, source)
    entry, _ = _save(world, source, target)
    _evict(world)
    world.clock[0] += 86401
    response = world.call("e0", "GET", f"/shifts/{source['id']}/business-entries")
    assert response.status_code == 200, response.text
    assert [item["id"] for item in response.json()["items"]] == [entry["id"]]
    assert response.json()["items"][0]["canEdit"] is False
    assert world.call("e0", "GET", f"/business-entries/files/{entry['fileIds'][0]}").content == _png()


def test_evicted_payroll_target_can_read_proxy_business_but_cannot_edit_it(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target = world.schedule("e1"), world.schedule("e0")
    _checkin(world, target)
    entry, body = _save(world, source, target, "e1")
    _evict(world)
    response = world.call("e0", "GET", f"/shifts/{target['id']}/business-entries")
    assert response.status_code == 200, response.text
    assert response.json()["items"][0]["canEdit"] is False
    assert world.call("e0", "GET", f"/business-entries/files/{entry['fileIds'][0]}").content == _png()
    assert_error(world.call("e0", "PUT", f"/business-entries/{entry['id']}",
                            {**body, "version": 1, "reason": "尝试代改"}), "FORBIDDEN", 403)
    assert world.sql("SELECT version FROM business_entries")[0]["version"] == 1


def test_evicted_business_submitter_can_upload_and_edit_until_original_deadline(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target = world.schedule("e0"), world.schedule("e1")
    _checkin(world, source)
    entry, body = _save(world, source, target)
    _evict(world)
    world.clock[0] += 86399
    upload = _upload(world, source, entry["id"], color="red")
    assert upload.status_code == 201, upload.text
    response = world.call("e0", "PUT", f"/business-entries/{entry['id']}",
                          {**body, "version": 1, "amountCents": 6061, "fileIds": [upload.json()["fileId"]], "reason": "补正金额"})
    assert response.status_code == 200, response.text
    updated = response.json()["entry"]
    assert updated["firstSubmittedAt"] == entry["firstSubmittedAt"]
    assert updated["editExpiresAt"] == entry["editExpiresAt"]
    assert (updated["version"], updated["amountCents"], updated["submitterId"]) == (2, 6061, "e0")
    assert updated["history"][0]["reason"] == "补正金额"
    assert len(world.sql("SELECT * FROM business_versions")) == 2


def test_window_attribution_freezes_max_work_id_against_same_second_checkins(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target = world.schedule("e0"), world.schedule("e1")
    _checkin(world, target)
    entry, body = _save(world, source, target, attributionMode="window", targetEmployeeId="e1")
    frozen = world.sql("SELECT max_work_id FROM business_attribution")[0]["max_work_id"]
    later = world.schedule("e1", date="2026-12-03")
    world.sql("INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES(?,?,?,?)",
              (later["id"], "A", "e1", world.clock[0]))
    picker = world.call("e0", "GET", f"/shifts/{source['id']}/business-targets?shopId=A&date=2026-12-03&entryId={entry['id']}")
    assert picker.status_code == 200, picker.text
    assert [s["id"] for s in picker.json()["windowShifts"] if s["employeeId"] == "e1"] == [target["id"]]
    response = world.call("e0", "PUT", f"/business-entries/{entry['id']}", {**body, "version": 1, "reason": "更正备注", "note": "新备注"})
    assert response.status_code == 200, response.text
    assert response.json()["entry"]["targetShiftId"] == target["id"]
    assert response.json()["entry"]["firstSubmittedAt"] == entry["firstSubmittedAt"]
    assert world.sql("SELECT max_work_id FROM business_attribution")[0]["max_work_id"] == frozen


def test_manual_attribution_selects_past_shift_without_leaking_payroll_fields(client, monkeypatch):
    world = _world(client, monkeypatch)
    source = world.schedule("e0", shops=["A", "B"])
    target = world.schedule("e1", shops=["A", "C"], date="2026-11-30")
    response = world.call("e0", "GET", f"/shifts/{source['id']}/business-targets?shopId=A&date=2026-11-30")
    assert response.status_code == 200, response.text
    assert [item["id"] for item in response.json()["dateShifts"]] == [target["id"]]
    assert_private(response.json())
    assert set(response.json()["dateShifts"][0]) == {"id", "date", "slot", "employeeId", "employeeName", "shopIds", "shopNames", "status", "startsAt", "endsAt"}
    assert response.json()["dateShifts"][0]["shopIds"] == ["A"]
    entry, _ = _save(world, source, target)
    assert (entry["sourceShift"]["date"], entry["targetShift"]["date"]) == (world.date, "2026-11-30")
    assert entry["targetShift"]["shopIds"] == ["A"]


def test_business_save_locks_both_shifts_without_fabricating_real_checkins(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target = world.schedule("e0"), world.schedule("e1")
    _save(world, source, target)
    assert [r["work_started"] for r in world.sql("SELECT work_started FROM schedules ORDER BY id")] == [1, 1]
    assert world.sql("SELECT * FROM work_entries") == []
    for actor in ("e0", "e1"):
        response = world.call(actor, "GET", "/schedules?date=2026-12-02")
        assert response.status_code == 200, response.text
        assert response.json()["items"][0]["shopCheckins"][0]["checkedIn"] is False
        workspace = world.call(actor, "GET", "/handoff/workspace")
        assert workspace.status_code == 200, workspace.text
        assert workspace.json()["shifts"][0]["startedShopIds"] == []


def test_confirmed_business_edit_resets_pending_and_records_review_event(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target = world.schedule("e0"), world.schedule("e1")
    entry, body = _save(world, source, target)
    world.sql("UPDATE business_entries SET checked_status='confirmed' WHERE id=?", (entry["id"],))
    response = world.call("e0", "PUT", f"/business-entries/{entry['id']}",
                          {**body, "version": 1, "amountCents": 4040, "reason": "凭据纠正"})
    assert response.status_code == 200, response.text
    changed = response.json()["entry"]
    assert (changed["version"], changed["checkedStatus"], changed["firstSubmittedAt"]) == (2, "pending", entry["firstSubmittedAt"])
    event = world.sql("SELECT * FROM review_events WHERE entity_type='business'")[0]
    assert event["actor_id"] == "e0" and event["entity_id"] == entry["id"]
    before, after = json.loads(event["before_json"]), json.loads(event["after_json"])
    assert before["checkedStatus"] == "confirmed" and after["checkedStatus"] == "pending"
    assert before["amount"] == 30.25 and after["amount"] == 40.4
    assert "source" in before and "target" in after and "files" in after
    assert len(world.sql("SELECT * FROM business_versions")) == 2


def test_business_unavailable_or_changed_targets_reject_without_partial_write(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target = world.schedule("e0"), world.schedule("e1")
    entry_id = uuid4().hex
    upload = _upload(world, source, entry_id)
    assert upload.status_code == 201, upload.text
    body = _body(source, target, upload.json()["fileId"])
    before = {table: world.sql(f"SELECT * FROM {table}") for table in ("business_entries", "business_versions", "business_attribution", "idempotency_keys")}
    for cancelled in (source, target):
        world.sql("UPDATE schedules SET status='cancelled' WHERE id=?", (cancelled["id"],))
        assert_error(world.call("e0", "PUT", f"/business-entries/{entry_id}", body), "BUSINESS_CONFLICT")
        world.sql("UPDATE schedules SET status='active' WHERE id=?", (cancelled["id"],))
    window_body = {**body, "attributionMode": "window", "targetEmployeeId": "e1"}
    assert_error(world.call("e0", "PUT", f"/business-entries/{entry_id}", window_body), "BUSINESS_CONFLICT")
    _checkin(world, target)
    later = world.schedule("e1", date="2026-12-03")
    world.sql("INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES(?,?,?,?)", (later["id"], "A", "e1", world.clock[0]))
    baseline_intents = world.sql("SELECT * FROM idempotency_keys")
    assert_error(world.call("e0", "PUT", f"/business-entries/{entry_id}", window_body), "BUSINESS_CONFLICT")
    assert world.sql("SELECT * FROM idempotency_keys") == baseline_intents
    for table in ("business_entries", "business_versions", "business_attribution"):
        assert world.sql(f"SELECT * FROM {table}") == before[table]
    assert world.sql("SELECT work_started FROM schedules WHERE id=?", (source["id"],))[0]["work_started"] == 0


def test_business_request_id_replays_concurrently_and_after_restart_with_live_access(client, monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import create_app
    world = _world(client, monkeypatch)
    source, target = world.schedule("e0"), world.schedule("e1")
    entry_id, key = uuid4().hex, uuid4().hex
    upload = _upload(world, source, entry_id)
    assert upload.status_code == 201, upload.text
    body = _body(source, target, upload.json()["fileId"])
    barrier = Barrier(4)
    def submit():
        barrier.wait(timeout=5)
        return world.call("e0", "PUT", f"/business-entries/{entry_id}", body, key)
    with ThreadPoolExecutor(max_workers=4) as pool:
        responses = list(pool.map(lambda _: submit(), range(4)))
    assert [response.status_code for response in responses] == [200] * 4
    assert all(response.json() == responses[0].json() for response in responses)
    assert len(world.sql("SELECT * FROM business_entries")) == 1
    assert len(world.sql("SELECT * FROM business_versions")) == 1
    assert len(world.sql("SELECT * FROM idempotency_keys WHERE request_id=?", (key,))) == 1
    assert_error(world.call("e0", "PUT", f"/business-entries/{entry_id}", {**body, "note": "篡改"}, key), "VERSION_CONFLICT")
    with TestClient(create_app(client.app.state.settings)) as restarted:
        response = restarted.put(f"/api/v1/business-entries/{entry_id}", json=body,
                                 headers={**world.headers["e0"], "X-Request-Id": key})
        assert response.status_code == 200 and response.json() == responses[0].json()
    world.clock[0] += 86400
    assert_error(world.call("e0", "PUT", f"/business-entries/{entry_id}", body, key), "ARTIFACT_EDIT_EXPIRED", 403)
    world.sql("DELETE FROM sessions WHERE user_id='e0'")
    assert_error(world.call("e0", "PUT", f"/business-entries/{entry_id}", body, key), "AUTH_REQUIRED", 401)


def test_business_wrong_source_version_context_and_uploader_leave_no_partial_writes(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target, alternative = world.schedule("e0"), world.schedule("e1"), world.schedule("e0", slot="afternoon")
    entry, body = _save(world, source, target)
    assert_error(world.call("e0", "PUT", f"/business-entries/{entry['id']}",
                            {**body, "sourceShiftId": alternative["id"], "version": 1, "reason": "换源"}), "VALIDATION_ERROR", 422)
    assert_error(world.call("e0", "PUT", f"/business-entries/{entry['id']}", body), "VERSION_CONFLICT")
    assert_error(_upload(world, source, uuid4().hex, actor="e1"), "FORBIDDEN", 403)
    foreign_entry = uuid4().hex
    foreign = _upload(world, source, foreign_entry)
    assert foreign.status_code == 201, foreign.text
    assert_error(world.call("e0", "PUT", f"/business-entries/{entry['id']}",
                            {**body, "version": 1, "reason": "引用其他业务图", "fileIds": [foreign.json()["fileId"]]}), "VALIDATION_ERROR", 422)
    manager_draft = _upload(world, source, entry["id"], actor="m0", color="green")
    assert manager_draft.status_code == 201, manager_draft.text
    assert_error(world.call("e0", "PUT", f"/business-entries/{entry['id']}",
                            {**body, "version": 1, "reason": "引用他人草稿", "fileIds": [manager_draft.json()["fileId"]]}), "FORBIDDEN", 403)
    assert len(world.sql("SELECT * FROM business_versions")) == 1
    assert world.sql("SELECT version,amount_cents FROM business_entries")[0] == {"version": 1, "amount_cents": 3025}


def test_business_legacy_history_cannot_leak_sensitive_or_unrelated_shop_fields(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target = world.schedule("e0", shops=["A", "B"]), world.schedule("e1", shops=["A", "C"])
    entry, _ = _save(world, source, target)
    snapshot = {"id": entry["id"], "shopId": "A", "amount": 30.25, "files": entry["fileIds"],
                "source": {**source, "wageDisplay": {"amountCents": 9000}},
                "target": {**target, "rateBp": 999}, "password_hash": "legacy-secret", "rateBp": 500}
    world.sql("UPDATE business_versions SET after_json=?", (json.dumps(snapshot),))
    response = world.call("e1", "GET", f"/shifts/{target['id']}/business-entries")
    assert response.status_code == 200, response.text
    history = response.json()["items"][0]["history"][0]["after"]
    assert_private(history, {"wageDisplay", "rateBp", "password_hash", "amount", "source", "target"})
    assert history["amountCents"] == 3025
    assert history["sourceShift"]["shopIds"] == history["targetShift"]["shopIds"] == ["A"]


def test_business_request_id_conflict_precedes_changed_source_target_or_path_validation(client, monkeypatch):
    world = _world(client, monkeypatch)
    source, target = world.schedule("e0"), world.schedule("e1")
    entry_id, key = uuid4().hex, uuid4().hex
    upload = _upload(world, source, entry_id)
    assert upload.status_code == 201, upload.text
    body = _body(source, target, upload.json()["fileId"])
    response = world.call("e0", "PUT", f"/business-entries/{entry_id}", body, key)
    assert response.status_code == 200, response.text
    cases = [
        (entry_id, {**body, "targetShiftId": "missing-target"}),
        (entry_id, {**body, "sourceShiftId": "missing-source"}),
        (uuid4().hex, body),
        (entry_id, {**body, "attributionMode": "window", "targetEmployeeId": "e7"}),
    ]
    for requested_id, changed in cases:
        assert_error(world.call("e0", "PUT", f"/business-entries/{requested_id}", changed, key), "VERSION_CONFLICT")
    assert len(world.sql("SELECT * FROM business_versions")) == 1
    assert world.sql("SELECT version FROM business_entries")[0]["version"] == 1
