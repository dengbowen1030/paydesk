"""Real HTTP image/proof acceptance scenarios imported by the R2 suite."""
from io import BytesIO

from PIL import Image
import pytest

from m2_helpers import M2World, assert_error
import hashlib
import json
from contextlib import closing
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

from app.core.db import connect_db
from m3_helpers import M3World


def save(world, shift, files, *, version=0, key=None, note="", actor="e0", phase="start"):
    body = {"shiftId": shift["id"], "phase": phase,
            "items": [{"shopId": shop, "version": version, "mainFileId": file_id,
                       "extraFileIds": [], "note": note, "reason": "更新" if version else ""}
                      for shop, file_id in files.items()]}
    return world.call(actor, "POST", "/proofs/save-batch", body, key)


def submitted(world, *, shops=None):
    shift = world.schedule(shops=shops)
    files = {shop: upload_proof(world, shift, png_bytes(), shop=shop).json()["fileId"]
             for shop in shift["shopIds"]}
    response = save(world, shift, files)
    assert response.status_code == 200, response.text
    return shift, files, response.json()["proofs"]


def png_bytes(format="PNG", size=(4, 3)):
    stream = BytesIO()
    Image.new("RGB", size, "red").save(stream, format=format)
    return stream.getvalue()


def upload_proof(world, shift, payload, actor="e0", shop="A", phase="start"):
    world.sql("INSERT OR IGNORE INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES(?,?,?,?)",(shift["id"],shop,shift["employeeId"],1))
    return world.client.post("/api/v1/proofs/upload", headers=world.headers[actor],
                             data={"shiftId": shift["id"], "shopId": shop, "phase": phase},
                             files={"file": ("untrusted.txt", payload, "text/plain")})


@pytest.mark.parametrize("kind", ["proofs", "business-entries", "chat"])
@pytest.mark.parametrize("format,expected", [("PNG", "image/png"), ("JPEG", "image/jpeg"), ("WEBP", "image/webp")])
def test_real_png_jpeg_webp_uploads_match_disk_metadata_and_diagnostics(client, monkeypatch, kind, format, expected):
    from pathlib import Path
    world = M3World(client, monkeypatch)
    shift = world.enter()
    payload = png_bytes(format)
    response = world.upload("e0", kind, shift=shift, entry_id=uuid4().hex, payload=payload)
    assert response.status_code == 201, response.text
    metadata = response.json()
    assert metadata["contentType"] == expected
    assert metadata["sizeBytes"] == len(payload)
    assert metadata["contentHash"] == hashlib.sha256(payload).hexdigest()
    table = "chat_files" if kind == "chat" else "proof_files"
    row = world.sql(f"SELECT * FROM {table} WHERE id=?", (metadata["fileId"],))[0]
    path = world.root / (row["id"] + "." + row["extension"])
    assert path.read_bytes() == payload
    with Image.open(path) as image:
        image.load()
        assert image.format == format
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[2] / "app" / "domain"))
    import diagnostics
    import backup
    with closing(connect_db(world.path)) as conn:
        inspected = diagnostics.inspect(conn, {"role": "boss", "id": "m0"}, world.root)
    assert inspected["ok"] is True and inspected["issueCount"] == 0, inspected
    assert inspected["checkedFiles"] == 1
    archive = world.path.parent / "proof-backup.zip"
    manifest = backup.create_backup(world.path, archive)
    assert manifest["files"]["proof-files/" + path.name]["sha256"] == metadata["contentHash"]
    restored = world.path.parent / "restored"
    backup.restore_backup(archive, restored)
    assert (restored / "proof-files" / path.name).read_bytes() == payload


@pytest.mark.parametrize("kind", ["proofs", "business-entries", "chat"])
def test_fake_extension_script_empty_and_truncated_images_are_rejected(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    for payload in (b"", b"hello", b"<script>alert(1)</script>", b"<svg/>",
                    png_bytes()[:40], png_bytes("JPEG")[:-10], png_bytes("GIF"), png_bytes("BMP")):
        response = world.upload("e0", kind, shift=shift, entry_id=uuid4().hex, payload=payload)
        assert_error(response, "INVALID_IMAGE", 422)
    assert world.sql("SELECT * FROM proof_files") == []
    assert world.sql("SELECT * FROM chat_files") == []
    assert list(world.root.iterdir()) == [] if world.root.exists() else True


def test_evicted_submitter_can_still_read_own_proofs_and_images(client, monkeypatch):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    items = [world.proof(shift, phase=phase) for phase in ("start", "end")]
    files = [item["mainFileId"] for item in items]
    world.evict()
    world.at(world.now + 90000)
    response = world.call("e0", "GET", f"/shifts/{shift['id']}/proofs")
    assert response.status_code == 200, response.text
    assert response.json()["items"][0]["canEdit"] is False
    assert response.json()["items"][0]["history"]
    from m3_helpers import image_bytes
    for file_id in files:
        image = world.call("e0", "GET", f"/proofs/files/{file_id}")
        assert image.status_code == 200 and image.content == image_bytes()


def test_evicted_proof_submitter_can_upload_and_edit_until_original_deadline(client, monkeypatch):
    from app.services import m3_common
    world = M3World(client, monkeypatch)
    shift = world.enter()
    items = [world.proof(shift)]
    world.evict()
    original = world.sql("SELECT first_submitted_at FROM proofs")[0]["first_submitted_at"]
    monkeypatch.setattr(m3_common, "now_epoch", lambda: original + 86399)
    uploaded = upload_proof(world, shift, png_bytes("JPEG"))
    assert uploaded.status_code == 201, uploaded.text
    response = save(world, shift, {"A": uploaded.json()["fileId"]}, version=1)
    assert response.status_code == 200, response.text
    proof = response.json()["proofs"][0]
    assert proof["firstSubmittedAt"] == items[0]["firstSubmittedAt"]
    assert proof["editExpiresAt"] == items[0]["editExpiresAt"]
    assert proof["version"] == 2 and len(proof["history"]) == 2
    assert proof["history"][0]["reason"] == "更新"
    assert world.sql("SELECT first_submitted_at FROM proofs")[0]["first_submitted_at"] == original


@pytest.mark.parametrize("kind", ["proofs", "business-entries", "chat"])
def test_image_over_eight_mib_is_rejected_before_persistent_storage(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    exact = png_bytes().ljust(8_388_608, b"\0")
    def upload(payload):
        return world.upload("e0", kind, shift=shift, entry_id=uuid4().hex, payload=payload)
    assert_error(upload(exact + b"x"), "INVALID_IMAGE", 422)
    assert world.sql("SELECT * FROM proof_files") == []
    assert world.sql("SELECT * FROM chat_files") == []
    response = upload(exact)
    assert response.status_code == 201, response.text
    assert response.json()["sizeBytes"] == 8_388_608


@pytest.mark.parametrize("kind", ["proofs", "business-entries", "chat"])
def test_image_over_twenty_million_pixels_is_rejected_as_decompression_bomb(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    def upload(payload):
        return world.upload("e0", kind, shift=shift, entry_id=uuid4().hex, payload=payload)
    assert_error(upload(png_bytes(size=(5000, 4001))), "INVALID_IMAGE", 422)
    assert world.sql("SELECT * FROM proof_files") == []
    assert world.sql("SELECT * FROM chat_files") == []
    response = upload(png_bytes(size=(5000, 4000)))
    assert response.status_code == 201, response.text


@pytest.mark.parametrize("kind", ["proofs", "business-entries", "chat"])
def test_content_hash_deduplication_preserves_context_and_uploader_isolation(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter(shops=["A", "B"])
    payload = png_bytes()
    entry_id = uuid4().hex
    def upload(actor="e0", shop="A", phase="start", identifier=entry_id, source=shift):
        return world.upload(actor, kind, shift=source, shop=shop, phase=phase, entry_id=identifier, payload=payload)
    with ThreadPoolExecutor(max_workers=4) as pool:
        responses = list(pool.map(lambda _: upload(), range(4)))
    assert all(r.status_code == 201 for r in responses)
    assert len({r.json()["fileId"] for r in responses}) == 1
    table = "chat_files" if kind == "chat" else "proof_files"
    assert len(world.sql(f"SELECT * FROM {table}")) == 1
    other_shop = upload(shop="B")
    assert other_shop.status_code == 201, other_shop.text
    assert other_shop.json()["fileId"] != responses[0].json()["fileId"]
    if kind == "proofs":
        other_phase = upload(phase="end")
        assert other_phase.status_code == 201, other_phase.text
        assert len({responses[0].json()["fileId"], other_phase.json()["fileId"], other_shop.json()["fileId"]}) == 3
        response = save(world, shift, {"A": responses[0].json()["fileId"]})
        assert response.status_code == 200, response.text
    elif kind == "business-entries":
        other_entry = upload(identifier=uuid4().hex)
        assert other_entry.status_code == 201, other_entry.text
        assert other_entry.json()["fileId"] != responses[0].json()["fileId"]
    manager = upload(actor="m0")
    assert manager.status_code == 201, manager.text
    assert manager.json()["fileId"] != responses[0].json()["fileId"]
    if kind != "chat":
        other_shift = world.schedule(date="2026-12-03", shops=["A"])
        world.sql("INSERT OR IGNORE INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES(?,?,?,?)",(other_shift["id"],"A","e0",world.now))
        other_source = upload(source=other_shift)
        assert other_source.status_code == 201, other_source.text
        assert other_source.json()["fileId"] != responses[0].json()["fileId"]
    original = world.sql(f"SELECT * FROM {table} WHERE id=?", (responses[0].json()["fileId"],))[0]
    target = world.root / (original["id"] + "." + original["extension"])
    assert target.read_bytes() == payload


def test_multishop_proof_batch_failure_rolls_back_every_store_and_review(client):
    world = M2World(client)
    shift, files, _ = submitted(world, shops=["A", "B"])
    world.sql("UPDATE proofs SET version=2 WHERE shop_id='B'")
    for shop in ("A", "B"):
        world.sql("INSERT INTO review_shops VALUES(?,?,100,200,?,'checked',1,1,'m0')", (shift["id"], shop, json.dumps({"start": 1})))
    tables = ("proofs", "proof_versions", "review_shops", "review_events", "schedules", "idempotency_keys", "audit_logs")
    before = {table: world.sql(f"SELECT * FROM {table}") for table in tables}
    response = save(world, shift, files, version=1)
    assert_error(response, "VERSION_CONFLICT")
    assert {table: world.sql(f"SELECT * FROM {table}") for table in tables} == before


def test_proof_stale_version_and_cancelled_shift_have_distinct_conflict_codes(client):
    world = M2World(client)
    shift, files, _ = submitted(world)
    assert_error(save(world, shift, files), "VERSION_CONFLICT")
    world.sql("UPDATE schedules SET status='cancelled' WHERE id=?", (shift["id"],))
    assert_error(save(world, shift, files, version=1), "PROOF_CONFLICT")
    assert len(world.sql("SELECT * FROM proof_versions")) == 1
    assert len(world.sql("SELECT * FROM idempotency_keys WHERE endpoint='/proofs/save-batch'")) == 1


def test_proof_edit_invalidates_confirmed_shop_review_and_preserves_amounts(client):
    world = M2World(client)
    shift, files, _ = submitted(world)
    world.sql("INSERT INTO review_shops VALUES(?,?,1234,5678,?,'checked',3,1,'m0')", (shift["id"], "A", json.dumps({"start": 1})))
    original = world.call("e0", "GET", f"/shifts/{shift['id']}/proofs").json()["items"][0]
    assert original["checkedStatus"] == "confirmed"
    response = save(world, shift, files, version=1, note="new")
    assert response.status_code == 200, response.text
    assert response.json()["proofs"][0]["checkedStatus"] == "pending"
    review = world.sql("SELECT * FROM review_shops")[0]
    assert (review["status"], review["version"], review["start_cents"], review["end_cents"]) == ("pending", 4, 1234, 5678)
    event = world.sql("SELECT * FROM review_events")[0]
    assert json.loads(event["before_json"])["status"] == "checked"
    assert json.loads(event["after_json"])["status"] == "pending"


def test_proof_batch_request_id_replays_exactly_and_rejects_changed_body(client):
    world = M2World(client)
    shift = world.schedule(shops=["A", "B"])
    files = {shop: upload_proof(world, shift, png_bytes(), shop=shop).json()["fileId"] for shop in ("A", "B")}
    key = uuid4().hex
    with ThreadPoolExecutor(max_workers=4) as pool:
        responses = list(pool.map(lambda _: save(world, shift, files, key=key), range(4)))
    assert all(r.status_code == 200 for r in responses), [r.text for r in responses]
    assert all(r.json() == responses[0].json() for r in responses)
    assert len(world.sql("SELECT * FROM proof_versions")) == 2
    assert len(world.sql("SELECT * FROM idempotency_keys WHERE request_id=?", (key,))) == 1
    assert_error(save(world, shift, files, key=key, note="changed"), "VERSION_CONFLICT")
    from fastapi.testclient import TestClient
    from app.main import create_app
    # A fresh application owns a new signing key but keeps persisted sessions and
    # the exact cached payload, even though current proof versions have advanced.
    with TestClient(create_app(client.app.state.settings)) as restarted:
        body = {"shiftId": shift["id"], "phase": "start", "items": [
            {"shopId": shop, "version": 0, "mainFileId": file_id, "extraFileIds": [], "note": "", "reason": ""}
            for shop, file_id in files.items()]}
        replayed = restarted.post("/api/v1/proofs/save-batch", json=body,
                                   headers={**world.headers["e0"], "X-Request-Id": key})
    assert replayed.status_code == 200, replayed.text
    assert replayed.json() == responses[0].json()


def test_image_identifier_collision_preserves_preexisting_immutable_file(client, monkeypatch):
    from app.services import images
    world = M3World(client, monkeypatch)
    shift = world.enter()
    proof = world.proof(shift)
    original = world.sql("SELECT * FROM proof_files WHERE id=?", (proof["mainFileId"],))[0]
    path = world.root / (original["id"] + "." + original["extension"])
    original_bytes = path.read_bytes()
    suffix = original["id"].rsplit("_", 1)[1]
    candidates = iter((suffix, "bbbbbbbbbbbb", "cccccccccccc"))
    monkeypatch.setattr(images.secrets, "token_hex", lambda length: next(candidates))
    uploaded = world.upload("m0", "proofs", shift=shift, payload=original_bytes)
    assert uploaded.status_code == 201, uploaded.text
    assert uploaded.json()["fileId"] != original["id"]
    assert path.read_bytes() == original_bytes
    assert len(world.sql("SELECT * FROM proof_files")) == 2


@pytest.mark.parametrize("kind", ["proofs", "business-entries", "chat"])
@pytest.mark.parametrize("failure_stage", ["metadata", "audit"])
def test_failed_image_transaction_removes_new_file_and_temporary_files(client, monkeypatch, kind, failure_stage):
    import sqlite3
    world = M3World(client, monkeypatch)
    shift = world.enter()
    table = ("chat_files" if kind == "chat" else "proof_files") if failure_stage == "metadata" else "audit_logs"
    world.sql(f"CREATE TRIGGER reject_upload BEFORE INSERT ON {table} BEGIN SELECT RAISE(ABORT, 'injected upload failure'); END")
    with pytest.raises(sqlite3.IntegrityError, match="injected upload failure"):
        world.upload("e0", kind, shift=shift, entry_id=uuid4().hex)
    assert world.sql("SELECT * FROM proof_files") == []
    assert world.sql("SELECT * FROM chat_files") == []
    assert list(world.root.iterdir()) == []


@pytest.mark.parametrize("kind", ["proofs", "business-entries", "chat"])
def test_protected_image_reader_rejects_path_metadata_and_missing_file(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    uploaded = world.upload("e0", kind, shift=shift, entry_id=uuid4().hex)
    assert uploaded.status_code == 201, uploaded.text
    identifier = uploaded.json()["fileId"]
    table = "chat_files" if kind == "chat" else "proof_files"
    world.sql(f"UPDATE {table} SET extension='../png' WHERE id=?", (identifier,))
    assert_error(world.call("e0", "GET", f"/{kind}/files/{identifier}"), "NOT_FOUND", 404)
    world.sql(f"UPDATE {table} SET extension='png' WHERE id=?", (identifier,))
    (world.root / (identifier + ".png")).unlink()
    assert_error(world.call("e0", "GET", f"/{kind}/files/{identifier}"), "NOT_FOUND", 404)
    assert_error(world.call("e0", "GET", f"/{kind}/files/bad%5Cidentifier"), "NOT_FOUND", 404)


@pytest.mark.parametrize("kind,module_name", [("proofs", "proofs"), ("business-entries", "business"), ("chat", "chat")])
def test_image_commit_failure_cleans_files_after_transaction_exit(client, monkeypatch, kind, module_name):
    from contextlib import contextmanager
    import importlib
    import sqlite3
    world = M3World(client, monkeypatch)
    shift = world.enter()
    route = importlib.import_module("app.api.v1." + module_name)

    class FailingCommit:
        def __init__(self, connection):
            self.connection = connection

        def __getattr__(self, name):
            return getattr(self.connection, name)

        def commit(self):
            raise sqlite3.OperationalError("injected commit failure")

    @contextmanager
    def failing_request_db(request):
        with closing(connect_db(world.path)) as conn:
            yield FailingCommit(conn)

    monkeypatch.setattr(route, "request_db", failing_request_db)
    with pytest.raises(sqlite3.OperationalError, match="injected commit failure"):
        world.upload("e0", kind, shift=shift, entry_id=uuid4().hex)
    assert world.sql("SELECT * FROM proof_files") == []
    assert world.sql("SELECT * FROM chat_files") == []
    assert list(world.root.iterdir()) == []


@pytest.mark.parametrize("kind", ["proofs", "business-entries", "chat"])
def test_protected_image_reader_refuses_symlink_before_reading_bytes(client, monkeypatch, kind):
    from pathlib import Path
    world = M3World(client, monkeypatch)
    shift = world.enter()
    uploaded = world.upload("e0", kind, shift=shift, entry_id=uuid4().hex)
    assert uploaded.status_code == 201, uploaded.text
    identifier = uploaded.json()["fileId"]
    target = world.root / (identifier + ".png")
    real_is_symlink = Path.is_symlink
    # Windows symlink creation requires host privileges; emulate only the
    # filesystem predicate while every HTTP/session/database/file byte is real.
    monkeypatch.setattr(Path, "is_symlink", lambda path: path == target or real_is_symlink(path))
    assert_error(world.call("e0", "GET", f"/{kind}/files/{identifier}"), "NOT_FOUND", 404)
    assert target.read_bytes()
