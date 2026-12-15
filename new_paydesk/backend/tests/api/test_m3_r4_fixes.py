"""M3-R4 upload authorization, lock scope, audit and draft-quota regressions."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.core.db import connect_db
from app.core.errors import AppError
from app.core.locks import write_lock, write_tx
from app.services import images
from m3_helpers import M3World, assert_error, image_bytes


UPLOAD_KINDS = ("proofs", "business-entries", "chat")
UPLOAD_ACTIONS = {
    "proofs": "proof.upload",
    "business-entries": "business.image.upload",
    "chat": "chat.upload",
}


def uploaded(world, kind, **kwargs):
    response = world.upload("e0", kind, **kwargs)
    assert response.status_code == 201, response.text
    return response.json()


def storage_snapshot(world):
    return {
        "proof_files": world.sql("SELECT * FROM proof_files ORDER BY id"),
        "chat_files": world.sql("SELECT * FROM chat_files ORDER BY id"),
        "audit_logs": world.sql("SELECT * FROM audit_logs ORDER BY id"),
        "disk": {str(path.relative_to(world.root)): path.read_bytes()
                 for path in world.root.rglob("*") if path.is_file()},
    }


def assert_quota(response):
    assert_error(response, "RATE_LIMITED", 429)
    assert response.headers["Retry-After"] == "60"
    assert response.json()["error"]["details"] == {"retryAfter": 60}
    assert response.json()["error"]["message"] == "待提交草稿图片过多，请先完成当前凭证/业务/消息提交后再上传"


@pytest.mark.parametrize("kind", UPLOAD_KINDS)
def test_duplicate_upload_reuses_file_and_records_only_one_audit(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    kwargs = {"shift": shift, "entry_id": uuid4().hex, "payload": image_bytes()}
    first = uploaded(world, kind, **kwargs)
    before = storage_snapshot(world)
    for _ in range(2):
        assert uploaded(world, kind, **kwargs) == first
    assert storage_snapshot(world) == before
    audits = world.sql("SELECT * FROM audit_logs WHERE action=? AND target_id=?",
                       (UPLOAD_ACTIONS[kind], first["fileId"]))
    assert len(audits) == 1


@pytest.mark.parametrize("kind", UPLOAD_KINDS)
def test_dedup_does_not_reuse_or_overwrite_same_size_corrupted_file(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    payload = image_bytes()
    kwargs = {"shift": shift, "entry_id": uuid4().hex, "payload": payload}
    original = uploaded(world, kind, **kwargs)
    original_path = world.root / f"{original['fileId']}.png"
    corruption = b"x" * len(payload)
    original_path.write_bytes(corruption)

    replacement = uploaded(world, kind, **kwargs)
    assert replacement["fileId"] != original["fileId"]
    assert replacement["contentHash"] == original["contentHash"]
    assert original_path.read_bytes() == corruption
    assert (world.root / f"{replacement['fileId']}.png").read_bytes() == payload
    assert len(world.sql("SELECT * FROM audit_logs WHERE action=?", (UPLOAD_ACTIONS[kind],))) == 2


def test_store_image_raw_bytes_fallback_validates_and_hashes_without_preparation(client, monkeypatch):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    actor = world.sql("SELECT * FROM users WHERE id='e0'")[0]
    payload = image_bytes()
    created_paths = []
    with closing(connect_db(world.path)) as conn, write_lock, write_tx(conn):
        metadata = images.store_image(conn, actor, world.root, payload, shift_id=shift["id"],
                                      shop_id="A", phase="start", created_paths=created_paths)
    assert created_paths
    assert metadata["contentHash"] == images.hashlib.sha256(payload).hexdigest()
    assert metadata["contentType"] == "image/png"
    assert metadata["sizeBytes"] == len(payload)
    assert (world.root / f"{metadata['fileId']}.png").read_bytes() == payload

    before = storage_snapshot(world)
    with pytest.raises(AppError) as rejected:
        with closing(connect_db(world.path)) as conn, write_lock, write_tx(conn):
            images.store_image(conn, actor, world.root, b"not an image", shift_id=shift["id"],
                               shop_id="A", phase="start", created_paths=[])
    assert rejected.value.code.value == "INVALID_IMAGE"
    assert rejected.value.http_status == 422
    assert storage_snapshot(world) == before


@pytest.mark.parametrize("published_kind", UPLOAD_KINDS)
def test_shared_draft_quota_allows_dedup_and_releases_capacity_after_publish(
    client, monkeypatch, published_kind,
):
    monkeypatch.setattr(images, "MAX_UNPUBLISHED_DRAFTS_PER_USER", 3)
    world = M3World(client, monkeypatch)
    shift = world.enter(shops=["A", "B"])
    entry_id = uuid4().hex
    drafts = {}
    for kind, color in zip(UPLOAD_KINDS, ("red", "green", "blue")):
        kwargs = {"shift": shift, "shop": "B" if kind == "business-entries" else "A",
                  "entry_id": entry_id, "payload": image_bytes(color=color)}
        drafts[kind] = (kwargs, uploaded(world, kind, **kwargs))

    before = storage_snapshot(world)
    for kind, (kwargs, metadata) in drafts.items():
        assert_quota(world.upload("e0", kind, **{**kwargs, "payload": image_bytes(color="yellow")}))
        assert uploaded(world, kind, **kwargs) == metadata
    assert storage_snapshot(world) == before

    file_id = drafts[published_kind][1]["fileId"]
    if published_kind == "proofs":
        response = world.call("e0", "POST", "/proofs/save-batch", world.proof_body(shift, file_id))
        expected_status = 200
    elif published_kind == "business-entries":
        response = world.call("e0", "PUT", f"/business-entries/{entry_id}",
                              world.business_body(shift, shift, file_id, shop="B"))
        expected_status = 200
    else:
        response = world.call("e0", "POST", "/chat/messages",
                              {"shopId": "A", "text": "", "fileIds": [file_id]})
        expected_status = 201
    assert response.status_code == expected_status, response.text

    uploaded(world, "chat", payload=image_bytes(color="yellow"))
    after = storage_snapshot(world)
    assert_quota(world.upload("e0", "chat", payload=image_bytes(color="purple")))
    assert storage_snapshot(world) == after


def test_proof_main_and_extra_files_both_stop_consuming_draft_quota(client, monkeypatch):
    monkeypatch.setattr(images, "MAX_UNPUBLISHED_DRAFTS_PER_USER", 3)
    world = M3World(client, monkeypatch)
    shift = world.enter()
    main = uploaded(world, "proofs", shift=shift, payload=image_bytes(color="red"))
    extra = uploaded(world, "proofs", shift=shift, payload=image_bytes(color="green"))
    uploaded(world, "chat", payload=image_bytes(color="blue"))
    assert_quota(world.upload("e0", "chat", payload=image_bytes(color="yellow")))

    body = world.proof_body(shift, main["fileId"])
    body["items"][0]["extraFileIds"] = [extra["fileId"]]
    response = world.call("e0", "POST", "/proofs/save-batch", body)
    assert response.status_code == 200, response.text
    for color in ("yellow", "purple"):
        uploaded(world, "chat", payload=image_bytes(color=color))
    assert_quota(world.upload("e0", "chat", payload=image_bytes(color="orange")))


def test_draft_quota_is_per_employee_and_managers_are_exempt(client, monkeypatch):
    monkeypatch.setattr(images, "MAX_UNPUBLISHED_DRAFTS_PER_USER", 1)
    world = M3World(client, monkeypatch)
    shift = world.enter()
    world.proof(shift)
    uploaded(world, "chat")
    world.legacy_enter("e1")
    first_other = world.upload("e1", "chat", payload=image_bytes(color="green"))
    assert first_other.status_code == 201, first_other.text
    assert_quota(world.upload("e1", "chat", payload=image_bytes(color="blue")))
    assert_quota(world.upload("e0", "chat", payload=image_bytes(color="blue")))
    for kind in UPLOAD_KINDS:
        entry_id = uuid4().hex
        for color in ("green", "blue"):
            response = world.upload("m0", kind, shift=shift, entry_id=entry_id,
                                    payload=image_bytes(color=color))
            assert response.status_code == 201, response.text


def test_concurrent_uploads_cannot_exceed_last_shared_draft_slot(client, monkeypatch):
    monkeypatch.setattr(images, "MAX_UNPUBLISHED_DRAFTS_PER_USER", 3)
    world = M3World(client, monkeypatch)
    shift = world.enter()
    uploaded(world, "proofs", shift=shift)
    uploaded(world, "chat")
    entry_id = uuid4().hex
    with ThreadPoolExecutor(max_workers=2) as pool:
        pending = [pool.submit(world.upload, "e0", kind, shift=shift, entry_id=entry_id,
                               payload=image_bytes(color=color))
                   for kind, color in (("business-entries", "green"), ("chat", "blue"))]
        responses = [future.result() for future in pending]
    assert sorted(response.status_code for response in responses) == [201, 429]
    assert_quota(next(response for response in responses if response.status_code == 429))
    state = storage_snapshot(world)
    assert len(state["proof_files"]) + len(state["chat_files"]) == 3
    assert len(state["disk"]) == 3
    assert not any(name.endswith(".tmp") for name in state["disk"])


def forbid_image_processing(monkeypatch):
    def forbidden(*args, **kwargs):
        pytest.fail("Unauthorized upload read or decoded image bytes")
    monkeypatch.setattr(images, "upload_bytes", forbidden)
    monkeypatch.setattr(images, "validate_image", forbidden)


@pytest.mark.parametrize("kind", UPLOAD_KINDS)
def test_upload_permission_failure_precedes_even_invalid_image_bytes(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    if kind == "chat":
        world.sql("UPDATE users SET status='disabled' WHERE id='e0'")
        actor, code = "e0", "ACCOUNT_NOT_APPROVED"
    else:
        actor, code = "e1", "FORBIDDEN"
    before = storage_snapshot(world)
    forbid_image_processing(monkeypatch)
    response = world.upload(actor, kind, shift=shift, entry_id=uuid4().hex, payload=b"not an image")
    assert_error(response, code, 403)
    assert storage_snapshot(world) == before


@pytest.mark.parametrize("kind", ("proofs", "business-entries"))
def test_expired_artifact_upload_precedes_invalid_image_processing(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    entry_id = uuid4().hex
    if kind == "proofs":
        world.proof(shift)
    else:
        world.business(shift, entry_id=entry_id)
    world.at(world.now + 86400)
    before = storage_snapshot(world)
    forbid_image_processing(monkeypatch)
    response = world.upload("e0", kind, shift=shift, entry_id=entry_id, payload=b"not an image")
    assert_error(response, "ARTIFACT_EDIT_EXPIRED", 403)
    assert storage_snapshot(world) == before


@pytest.mark.parametrize("reason", ("history", "disabled"))
def test_chat_read_only_precedes_invalid_image_processing(client, monkeypatch, reason):
    world = M3World(client, monkeypatch)
    world.enter()
    query = "?date=2026-12-01" if reason == "history" else ""
    if reason == "disabled":
        world.sql("UPDATE shops SET status='inactive' WHERE id='A'")
    before = storage_snapshot(world)
    forbid_image_processing(monkeypatch)
    response = world.upload("e0", "chat", payload=b"not an image", query=query)
    assert_error(response, "CHAT_READ_ONLY", 409)
    assert storage_snapshot(world) == before


@pytest.mark.parametrize("kind", UPLOAD_KINDS)
def test_upload_reads_decodes_and_hashes_without_blocking_global_writer(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    original_read, original_validate = images.upload_bytes, images.validate_image
    original_hash, original_store = images.hashlib.sha256, images.store_image
    stages = []

    def writer_available():
        acquired = write_lock.acquire(blocking=False)
        if acquired:
            write_lock.release()
        return acquired

    with ThreadPoolExecutor(max_workers=1) as writer:
        def outside_lock(stage, operation):
            def wrapped(*args, **kwargs):
                assert writer.submit(writer_available).result(timeout=5), stage
                stages.append(stage)
                return operation(*args, **kwargs)
            return wrapped

        def locked_store(conn, *args, **kwargs):
            assert conn.in_transaction
            assert not writer.submit(writer_available).result(timeout=5)
            stages.append("store")
            return original_store(conn, *args, **kwargs)

        monkeypatch.setattr(images, "upload_bytes", outside_lock("read", original_read))
        monkeypatch.setattr(images, "validate_image", outside_lock("decode", original_validate))
        monkeypatch.setattr(images, "hashlib", SimpleNamespace(sha256=outside_lock("hash", original_hash)))
        monkeypatch.setattr(images, "store_image", locked_store)
        entry_id = uuid4().hex
        first = uploaded(world, kind, shift=shift, entry_id=entry_id)
        assert uploaded(world, kind, shift=shift, entry_id=entry_id) == first
    assert stages == ["read", "decode", "hash", "store"] * 2


@pytest.mark.parametrize("kind", UPLOAD_KINDS)
def test_session_revoked_during_prepare_is_rechecked_before_storage(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    original_prepare = images.prepare_image
    before = storage_snapshot(world)

    def prepare_then_revoke(file):
        prepared = original_prepare(file)
        world.sql("DELETE FROM sessions WHERE user_id='e0'")
        return prepared

    monkeypatch.setattr(images, "prepare_image", prepare_then_revoke)
    response = world.upload("e0", kind, shift=shift, entry_id=uuid4().hex)
    assert_error(response, "AUTH_REQUIRED", 401)
    assert storage_snapshot(world) == before


@pytest.mark.parametrize("kind", UPLOAD_KINDS)
def test_business_permission_changed_during_prepare_is_rechecked_before_storage(client, monkeypatch, kind):
    world = M3World(client, monkeypatch)
    shift = world.enter()
    original_prepare = images.prepare_image
    before = storage_snapshot(world)

    def prepare_then_revoke(file):
        prepared = original_prepare(file)
        if kind == "chat":
            world.sql("UPDATE users SET status='disabled' WHERE id='e0'")
        else:
            world.sql("UPDATE schedules SET employee_id='e1' WHERE id=?", (shift["id"],))
        return prepared

    monkeypatch.setattr(images, "prepare_image", prepare_then_revoke)
    response = world.upload("e0", kind, shift=shift, entry_id=uuid4().hex)
    assert_error(response, "ACCOUNT_NOT_APPROVED" if kind == "chat" else "FORBIDDEN", 403)
    assert storage_snapshot(world) == before
