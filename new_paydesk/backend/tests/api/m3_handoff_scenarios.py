"""HTTP acceptance scenarios for handoff and cross-module authorization."""
from uuid import uuid4

from m3_helpers import M3World, assert_error, assert_private, image_bytes


def test_check_in_own_shift_creates_per_shop_work_entries_and_schedule_checkins(client, monkeypatch):
    w = M3World(client, monkeypatch)
    shift = w.schedule(shops=["A", "B"])
    for shop in shift["shopIds"]:
        w.proof(shift, shop=shop)
    assert w.sql("SELECT * FROM work_entries") == []
    response = w.checkin(shift)
    assert response.status_code == 200, response.text
    assert response.json()["checkedInShopIds"] == ["A", "B"]
    assert response.json()["windowShopIds"] == []
    rows = w.sql("SELECT * FROM work_entries")
    assert [(r["shop_id"], r["employee_id"], r["entered_at"]) for r in rows] == [("A", "e0", w.now), ("B", "e0", w.now)]
    saved = w.call("e0", "GET", f"/schedules?date={w.date}").json()["items"][0]
    assert saved["workStarted"] is True and saved["version"] == 2
    assert all(c["checkedIn"] and c["enteredAt"] == "2026-12-02T06:10:00+08:00" for c in saved["shopCheckins"])
    assert w.sql("SELECT * FROM wages") == []
    assert w.sql("SELECT action FROM schedule_history ORDER BY id DESC LIMIT 1") == [{"action": "check-in"}]
    assert w.sql("SELECT ip FROM audit_logs WHERE action='handoff.check-in'")[0]["ip"]


def test_overnight_check_in_remains_available_after_beijing_midnight(client, monkeypatch):
    w = M3World(client, monkeypatch)
    w.at("2026-12-02T01:00:00+08:00")
    shift = w.schedule(date="2026-12-01", slot="overnight")
    w.proof(shift)
    response = w.call("e0", "GET", "/handoff/workspace")
    assert response.status_code == 200, response.text
    assert [(s["id"], s["canStartWork"]) for s in response.json()["shifts"]] == [(shift["id"], True)]
    result = w.checkin(shift)
    assert result.status_code == 200, result.text
    assert result.json()["shift"]["date"] == "2026-12-01"
    assert result.json()["shift"]["endsAt"] == "2026-12-02T06:00:00+08:00"
    w.at("2026-12-02T06:00:00+08:00")
    unfinished = w.call("e0", "GET", "/handoff/workspace").json()["shifts"]
    assert [(s["id"], s["canStartWork"]) for s in unfinished] == [(shift["id"], False)]
    w.at("2026-12-03T00:00:00+08:00")
    assert w.call("e0", "GET", "/handoff/workspace").json()["shifts"] == []


def test_repeated_check_in_never_refreshes_window_order_or_entry_time(client, monkeypatch):
    w = M3World(client, monkeypatch)
    shift, key = w.schedule(), uuid4().hex
    w.proof(shift)
    first = w.checkin(shift, key=key)
    assert first.status_code == 200, first.text
    before = w.sql("SELECT * FROM work_entries")
    assert w.checkin(shift, key=key).json() == first.json()
    assert w.checkin(shift).status_code == 200
    w.evict()
    for intent in (key, uuid4().hex):
        assert w.checkin(shift,key=intent).status_code == 200
    assert w.sql("SELECT * FROM work_entries WHERE employee_id='e0'") == before
    result = w.call("m0", "GET", "/handoff/workspace").json()
    assert [p["employeeId"] for p in result["windowShops"][0]["recentEmployees"]] == []


def test_check_in_rejects_before_start_and_at_exclusive_end(client, monkeypatch):
    w = M3World(client, monkeypatch)
    shift = w.schedule()
    for moment in ("2026-12-02T05:59:59+08:00", "2026-12-02T13:00:00+08:00"):
        w.at(moment)
        assert_error(w.checkin(shift), "WORK_ENTRY_OUT_OF_WINDOW")
    assert w.sql("SELECT * FROM work_entries") == []
    assert w.sql("SELECT work_started,version FROM schedules") == [{"work_started": 0, "version": 1}]
    assert w.sql("SELECT * FROM idempotency_keys WHERE endpoint LIKE '%check-in%'") == []


def test_cancelled_shift_or_inactive_shop_check_in_rolls_back_all_shops(client, monkeypatch):
    w = M3World(client, monkeypatch)
    cancelled = w.schedule("e1")
    w.sql("UPDATE schedules SET status='cancelled' WHERE id=?", (cancelled["id"],))
    assert_error(w.checkin(cancelled), "WORK_ENTRY_OUT_OF_WINDOW")
    shift = w.schedule(shops=["A", "B"])
    for shop in shift["shopIds"]:
        w.proof(shift, shop=shop)
    w.sql("UPDATE shops SET status='inactive' WHERE id='B'")
    before = {table: w.sql(f"SELECT * FROM {table}") for table in ("schedules", "schedule_history", "idempotency_keys", "audit_logs")}
    assert_error(w.checkin(shift), "WORK_ENTRY_OUT_OF_WINDOW")
    assert w.sql("SELECT * FROM work_entries") == []
    for table, snapshot in before.items():
        assert w.sql(f"SELECT * FROM {table}") == snapshot


def test_employee_cannot_check_in_another_employees_shift(client, monkeypatch):
    w = M3World(client, monkeypatch)
    shift = w.schedule("e1")
    for actor in ("e0", "m0"):
        assert_error(w.checkin(shift, actor), "FORBIDDEN", 403)
    assert w.sql("SELECT * FROM work_entries") == []


def test_workspace_hides_recent_names_outside_window_and_employee_wage_fields(client, monkeypatch):
    w = M3World(client, monkeypatch)
    own = w.enter(shops=["A", "B"], actor="e0")
    w.evict("B")
    result = w.call("e0", "GET", "/handoff/workspace")
    assert result.status_code == 200, result.text
    data = result.json()
    assert [s["id"] for s in data["shifts"]] == [own["id"]]
    windows = {s["shopId"]: s for s in data["windowShops"]}
    assert windows["A"]["inRecentWindow"] is False
    assert windows["B"]["recentEmployees"] == [] and windows["B"]["inRecentWindow"] is False
    assert_private(data)
    for actor in ("m0", "m1", "m2"):
        data = w.call(actor, "GET", "/handoff/workspace").json()
        assert len(data["shifts"]) == 5
        assert all(s["canStartWork"] is False for s in data["shifts"])
        assert len(next(s for s in data["windowShops"] if s["shopId"] == "B")["recentEmployees"]) == 0


def test_unrelated_employee_cannot_read_other_shift_records(client, monkeypatch):
    w=M3World(client,monkeypatch)
    w.enter(shops=['A','B'])
    peer=w.schedule('e1',['A','B'],date='2026-12-01')
    for shop in ('A','B'):
        path=f'/handoff/records?date=2026-12-01&shopId={shop}'
        assert_error(w.call('e0','GET',path),'SHOP_WINDOW_FORBIDDEN',403)
        assert w.call('m0','GET',path).json()['bundles'][0]['shift']['id']==peer['id']
    w.evict()
    assert_error(w.call('e0','GET',path),'SHOP_WINDOW_FORBIDDEN',403)


def test_unrelated_employee_never_reads_other_proof_image(client,monkeypatch):
    w=M3World(client,monkeypatch)
    w.enter()
    peer=w.schedule('e1',date='2026-12-01')
    proof=w.proof(peer)
    path=f"/proofs/files/{proof['mainFileId']}"
    assert_error(w.call('e0','GET',path),'SHOP_WINDOW_FORBIDDEN',403)
    assert w.call('e1','GET',path).content==image_bytes()
    w.evict()
    assert_error(w.call('e0','GET',path),'SHOP_WINDOW_FORBIDDEN',403)


def test_handoff_records_merge_own_associations_when_all_windows_are_lost(client, monkeypatch):
    w = M3World(client, monkeypatch)
    own = w.enter()
    w.proof(own)
    peer = w.schedule("e1", ["A", "B"], date="2026-12-01")
    submitted = w.business(own, peer)
    proxy = w.business(peer, own)
    unrelated = w.business(peer, peer, shop="B")
    w.evict()
    for suffix in ("", "&shopId=A"):
        response = w.call("e0", "GET", f"/handoff/records?date={w.date}" + suffix)
        assert response.status_code == 200, response.text
        data = response.json()
        assert data["windowShopIds"] == []
        assert {b["shift"]["id"] for b in data["bundles"]} == {own["id"]}
        bundle = data["bundles"][0]
        assert {e["id"] for e in bundle["businessEntries"]} == {submitted["id"], proxy["id"]}
        assert unrelated["id"] not in str(data)
        assert bundle["shift"]["shopIds"] == ["A"]
        assert len(bundle["proofs"]) == 1
        assert all(e["history"] for e in bundle["businessEntries"])
        assert_private(data)


def test_explicit_shop_without_window_or_same_date_association_is_forbidden(client, monkeypatch):
    w = M3World(client, monkeypatch)
    w.schedule(date="2026-12-01")
    assert_error(w.call("e0", "GET", f"/handoff/records?date={w.date}&shopId=A"), "SHOP_WINDOW_FORBIDDEN", 403)
    response = w.call("e0", "GET", f"/handoff/records?date={w.date}")
    assert response.status_code == 200 and response.json()["bundles"] == []
    assert w.call("e0", "GET", "/handoff/records?date=2026-12-01&shopId=A").status_code == 200


def test_exact_twenty_four_hours_rejects_submitter_uploads_and_modifications(client, monkeypatch):
    w = M3World(client, monkeypatch)
    own = w.schedule()
    proof, entry = w.proof(own), w.business(own)
    w.now += 86400
    before = {table: w.sql(f"SELECT * FROM {table}") for table in ("proof_files", "proofs", "proof_versions", "business_entries", "business_versions", "idempotency_keys")}
    responses = [w.upload("e0", "proofs", shift=own), w.upload("e0", "business-entries", shift=own, entry_id=entry["id"]),
                 w.call("e0", "POST", "/proofs/save-batch", w.proof_body(own, proof["mainFileId"], version=1, reason="更正")),
                 w.call("e0", "PUT", f"/business-entries/{entry['id']}", w.business_body(own, own, entry["fileIds"][0], version=1, reason="更正"))]
    for response in responses:
        assert_error(response, "ARTIFACT_EDIT_EXPIRED", 403)
    for table, snapshot in before.items():
        assert w.sql(f"SELECT * FROM {table}") == snapshot
    for path in (f"/shifts/{own['id']}/proofs", f"/shifts/{own['id']}/business-entries", f"/proofs/files/{proof['mainFileId']}", f"/business-entries/files/{entry['fileIds'][0]}"):
        assert w.call("e0", "GET", path).status_code == 200


def test_manager_can_edit_expired_existing_artifacts_with_a_reason(client, monkeypatch):
    w = M3World(client, monkeypatch)
    own = w.schedule()
    proof, entry = w.proof(own), w.business(own)
    w.now += 86401
    for version, actor in enumerate(("m0", "m1", "m2"), 1):
        p = w.call(actor, "POST", "/proofs/save-batch", w.proof_body(own, proof["mainFileId"], version=version, reason="店长修订"))
        b = w.call(actor, "PUT", f"/business-entries/{entry['id']}", w.business_body(own, own, entry["fileIds"][0], version=version, reason="店长修订"))
        assert p.status_code == b.status_code == 200, (p.text, b.text)
        for item, original in ((p.json()["proofs"][0], proof), (b.json()["entry"], entry)):
            assert item["firstSubmittedAt"] == original["firstSubmittedAt"]
            assert item["submitterId"] == "e0"
            assert item["version"] == version + 1
            assert item["history"][0]["actorName"] == actor
        assert_error(w.upload(actor, "proofs", shift=own, phase="end"), "FORBIDDEN", 403)


def test_same_shop_window_peer_cannot_read_unsaved_draft_images(client, monkeypatch):
    w = M3World(client, monkeypatch)
    own = w.enter()
    w.legacy_enter("e1")
    entry_id = uuid4().hex
    uploads = {kind: w.upload("e0", kind, shift=own, entry_id=entry_id) for kind in ("proofs", "business-entries", "chat")}
    for kind, response in uploads.items():
        assert response.status_code == 201, response.text
        path = f"/{kind}/files/{response.json()['fileId']}"
        assert_error(w.call("e1", "GET", path), "FORBIDDEN", 403)
        for actor in ("e0", "m0"):
            assert w.call(actor, "GET", path).content == image_bytes()
    pfile = uploads["proofs"].json()["fileId"]
    assert w.call("e0", "POST", "/proofs/save-batch", w.proof_body(own, pfile)).status_code == 200
    assert_error(w.call("e1", "GET", f"/proofs/files/{pfile}"),"SHOP_WINDOW_FORBIDDEN",403)
    # A saved record does not publish a different, newly uploaded draft.
    draft = w.upload("e0", "proofs", shift=own, payload=image_bytes(color="blue")).json()["fileId"]
    assert_error(w.call("e1", "GET", f"/proofs/files/{draft}"), "FORBIDDEN", 403)


def test_protected_images_send_private_no_store_nosniff_and_reauthorize_each_get(client, monkeypatch):
    w = M3World(client, monkeypatch)
    peer = w.enter("e1")
    w.legacy_enter("e0")
    proof, entry = w.proof(peer), w.business(peer)
    upload = w.upload("e1", "chat")
    assert upload.status_code == 201, upload.text
    chat_id = upload.json()["fileId"]
    assert w.call("e1", "POST", "/chat/messages", {"shopId": "A", "fileIds": [chat_id]}).status_code == 201
    paths = [f"/proofs/files/{proof['mainFileId']}", f"/business-entries/files/{entry['fileIds'][0]}", f"/chat/files/{chat_id}"]
    for path in paths:
        response = w.call("e1", "GET", path)
        assert response.status_code == 200, response.text
        assert response.content == image_bytes()
        assert response.headers["content-type"] == "image/png"
        assert response.headers["cache-control"] == "private, no-store"
        assert response.headers["x-content-type-options"] == "nosniff"
    w.evict(actors=("e2", "e3", "e4", "e5"))
    for path in paths[:-1]:
        assert_error(w.call("e0", "GET", path), "SHOP_WINDOW_FORBIDDEN", 403)
    assert w.call("e0","GET",paths[-1]).status_code==200
    w.sql("UPDATE users SET status='disabled' WHERE id='e1'")
    for path in paths:
        assert_error(w.call("e1","GET",path),"ACCOUNT_NOT_APPROVED",403)
