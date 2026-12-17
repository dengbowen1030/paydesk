"""WeCom outbox acceptance: isolated SQLite and mocked HTTP only."""
import base64
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime
import hashlib
import importlib.util
import io
import json
import random
from pathlib import Path
import sqlite3
from uuid import uuid4
from urllib.error import HTTPError, URLError

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core.config import Settings
from app.core.db import connect_db
from app.core.locks import write_lock, write_tx
from app.main import create_app
from app.services import wecom
from m3_helpers import M3World, image_bytes


WEBHOOK = "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=synthetic-test-key"


@pytest.fixture
def world_factory(tmp_path, monkeypatch):
    clients = []
    sent = []
    monkeypatch.setattr(wecom, "start_worker", lambda app: None)
    monkeypatch.setattr(wecom, "send_message", lambda url, payload: sent.append(payload))

    def make(*, configured=True, summary_time="22:00"):
        app = create_app(Settings(
            db_path=tmp_path / f"{uuid4().hex}.sqlite3",
            wecom_webhook_url=WEBHOOK if configured else None,
            wecom_daily_summary_time=summary_time,
        ))
        client = TestClient(app)
        client.__enter__()
        clients.append(client)
        world = M3World(client, monkeypatch, employees=3)
        world.sent = sent
        world.settings = app.state.settings
        return world

    yield make
    for client in reversed(clients):
        client.__exit__(None, None, None)


@pytest.fixture
def world(world_factory):
    return world_factory()


def save(world, *, source=None, target=None, shop="A", kind="refund", amount=3025,
         pictures=None, note="私密备注不得外发", reason="私密原因不得外发", occurred_at=None, key=None):
    source = source or world.schedule(shops=[shop])
    target = target or source
    entry_id = uuid4().hex
    file_ids = []
    for picture in [image_bytes()] if pictures is None else pictures:
        upload = world.upload(source["employeeId"], "business-entries", shift=source,
                              shop=shop, entry_id=entry_id, payload=picture)
        assert upload.status_code == 201, upload.text
        file_ids.append(upload.json()["fileId"])
    body = {
        "version": 0, "sourceShiftId": source["id"], "shopId": shop, "type": kind,
        "amountCents": amount, "occurredAt": occurred_at or "2026-12-02T06:10:00+08:00",
        "attributionMode": "manual", "targetShiftId": target["id"], "fileIds": file_ids,
        "note": note, "reason": reason,
    }
    response = world.call(source["employeeId"], "PUT", f"/business-entries/{entry_id}", body, key=key)
    assert response.status_code == 200, response.text
    return response.json()["entry"], body


def outbox(world):
    return world.sql("SELECT * FROM wecom_outbox ORDER BY created_at,rowid")


def at(value):
    return int(datetime.fromisoformat(value).timestamp())


def enqueue_daily(world, value):
    with closing(connect_db(world.path)) as conn, write_tx(conn):
        return wecom.enqueue_daily_summary(conn, world.settings, at(value))


def test_unconfigured_webhook_silently_skips_business_and_daily(world_factory):
    world = world_factory(configured=False)
    save(world)
    assert enqueue_daily(world, "2026-12-02T23:00:00+08:00") is None
    assert not outbox(world)
    wecom.WecomWorker(world.client.app).tick(now=world.now)
    assert not world.sent


@pytest.mark.parametrize("webhook", [None, "", "  "])
def test_unconfigured_webhook_never_starts_a_worker(tmp_path, monkeypatch, webhook):
    starts = []
    monkeypatch.setattr(wecom.WecomWorker, "start", lambda worker: starts.append(worker))
    application = create_app(Settings(db_path=tmp_path / "not-created.sqlite3", wecom_webhook_url=webhook))
    assert wecom.start_worker(application) is None
    assert not starts
    assert not application.state.settings.db_path.exists()


def test_webhook_configuration_starts_worker_automatically(tmp_path, monkeypatch):
    starts = []
    monkeypatch.setattr(wecom.WecomWorker, "start", lambda worker: starts.append(worker))
    application = create_app(Settings(db_path=tmp_path / "not-created.sqlite3", wecom_webhook_url=WEBHOOK))
    worker = wecom.start_worker(application)
    assert starts == [worker]
    assert worker.application is application


def test_webhook_configuration_automatically_enqueues_refund_and_daily(world):
    save(world)
    assert enqueue_daily(world, "2026-12-02T23:00:00+08:00")
    assert {row["kind"] for row in outbox(world)} == {"refund", "daily_summary"}
    assert "synthetic-test-key" not in json.dumps(outbox(world))
    assert not world.sent


@pytest.mark.parametrize("kind", ["transfer", "afterSales", "cost", "deposit", "usedDeposit"])
def test_non_refunds_do_not_enqueue_realtime_messages(world, kind):
    save(world, kind=kind)
    assert not outbox(world)


def test_refund_snapshot_is_private_ordered_and_edit_supersedes_pending_message(world):
    entry, body = save(world, pictures=[image_bytes(), image_bytes(color="blue")])
    rows = outbox(world)
    assert len(rows) == 1
    row = rows[0]
    assert row["status"] == "pending" and row["attempts"] == 0 and row["message_index"] == 0
    payload = json.loads(row["payload_json"])
    text = payload["messages"][0]["markdown"]["content"]
    for value in ("店A", "e0", "2026-12-02", "30.25", "2026-12-02 06:10"):
        assert value in text
    assert "早" in text or "06:00" in text
    assert "私密" not in row["payload_json"] and "备注" not in text and "原因" not in text
    assert [item["fileId"] for item in payload["messages"][1:]] == entry["fileIds"]
    response = world.call("e0", "PUT", f"/business-entries/{entry['id']}",
                          {**body, "version": 1, "amountCents": 6061, "reason": "更正金额"})
    assert response.status_code == 200, response.text
    original, update = outbox(world)
    assert original["payload_json"] == row["payload_json"] and original["status"] == "cancelled"
    assert update["kind"] == "refund_update" and update["status"] == "pending"
    updated = json.loads(update["payload_json"])["messages"]
    assert "60.61" in updated[0]["markdown"]["content"] and "私密" not in update["payload_json"]
    assert [item["fileId"] for item in updated[1:]] == entry["fileIds"]
    assert world.sent == []


def test_refund_retry_replays_business_without_duplicate_outbox(world):
    key = uuid4().hex
    entry, body = save(world, key=key)
    response = world.call("e0", "PUT", f"/business-entries/{entry['id']}", body, key=key)
    assert response.status_code == 200, response.text
    assert response.json()["entry"] == entry
    assert len(outbox(world)) == 1


def withdraw(world, entry):
    response = world.call("e0", "POST", f"/business-entries/{entry['id']}/withdraw",
                          {"version": entry["version"], "reason": "重复提交"})
    assert response.status_code == 200, response.text


def test_withdrawal_only_stops_matching_unsent_refund(world):
    source = world.schedule()
    cancelled, _ = save(world, source=source, amount=1111)
    other, _ = save(world, source=source, amount=2222)
    withdraw(world, cancelled)
    worker = wecom.WecomWorker(world.client.app)
    for _ in range(4):
        worker.tick(now=world.now)
    assert [message["msgtype"] for message in world.sent] == ["markdown", "image"]
    assert "22.22" in world.sent[0]["markdown"]["content"]
    rows = {row["event_key"]: row for row in outbox(world)}
    stopped = rows[f"refund:{cancelled['id']}"]
    assert stopped["status"] == "cancelled" and stopped["attempts"] == 0
    assert rows[f"refund:{other['id']}"]["status"] == "sent"
    withdraw(world, other)
    worker.tick(now=world.now)
    after = {row["event_key"]: row for row in outbox(world)}
    assert len(after) == 3 and all(after[key] == value for key, value in rows.items())
    assert len(world.sent) == 3 and "退款已撤回" in world.sent[-1]["markdown"]["content"]


def test_withdrawn_refund_never_retries_after_restart(world, monkeypatch):
    entry, _ = save(world)
    calls = []

    def fail(url, payload):
        calls.append(payload["msgtype"])
        raise OSError("temporary failure")

    monkeypatch.setattr(wecom, "send_message", fail)
    wecom.WecomWorker(world.client.app).tick(now=world.now)
    retry_at = outbox(world)[0]["next_attempt_at"]
    withdraw(world, entry)
    wecom.WecomWorker(world.client.app).tick(now=retry_at)
    assert calls == ["markdown"]
    assert len(outbox(world)) == 1 and outbox(world)[0]["status"] == "cancelled"


def test_withdrawal_during_image_processing_preserves_delivered_markdown(world, monkeypatch):
    entry, _ = save(world, pictures=[image_bytes(), image_bytes(color="blue")])
    prepare = wecom.prepare_image

    def withdraw_before_sending(payload):
        withdraw(world, entry)
        return prepare(payload)

    monkeypatch.setattr(wecom, "prepare_image", withdraw_before_sending)
    worker = wecom.WecomWorker(world.client.app)
    for _ in range(3):
        worker.tick(now=world.now)
    assert [message["msgtype"] for message in world.sent] == ["markdown", "markdown"]
    assert "退款已撤回" in world.sent[-1]["markdown"]["content"]
    row, update = outbox(world)
    assert row["status"] == "cancelled" and row["message_index"] == 1
    assert update["kind"] == "refund_update" and update["status"] == "sent"


def test_withdrawal_does_not_undo_an_in_flight_image(world, monkeypatch):
    entry, _ = save(world)
    worker = wecom.WecomWorker(world.client.app)
    worker.tick(now=world.now)

    def accept_while_withdrawing(url, payload):
        world.sent.append(payload)
        if payload["msgtype"] == "image":
            withdraw(world, entry)

    monkeypatch.setattr(wecom, "send_message", accept_while_withdrawing)
    worker.tick(now=world.now)
    worker.tick(now=world.now)
    assert [message["msgtype"] for message in world.sent] == ["markdown", "image", "markdown"]
    assert "退款已撤回" in world.sent[-1]["markdown"]["content"]
    assert [row["status"] for row in outbox(world)] == ["cancelled", "sent"]


def test_legacy_refund_without_images_still_has_one_markdown(world):
    source = world.schedule()
    # Current form requires screenshots; historical records can have none.
    world.sql("INSERT INTO business_entries(id,source_shift_id,target_shift_id,shop_id,submitter_id,type,"
              "amount_cents,occurred_at,files_json,note,first_submitted_at,updated_at,version,checked_status) "
              "VALUES(?,?,?,'A','e0','refund',123,'2026-12-02T06:10:00+08:00','[]','private',?,?,1,'pending')",
              (uuid4().hex, source["id"], source["id"], world.now, world.now))
    with closing(connect_db(world.path)) as conn, write_tx(conn):
        row = conn.execute("SELECT * FROM business_entries").fetchone()
        assert wecom.enqueue_refund(conn, world.settings, row)
        assert wecom.enqueue_refund(conn, world.settings, row) is None
    messages = json.loads(outbox(world)[0]["payload_json"])["messages"]
    assert len(messages) == 1 and messages[0]["msgtype"] == "markdown"


def test_outbox_and_business_rollback_together(world, monkeypatch):
    source = world.schedule()
    from app.api.v1 import business as route
    original = route.remember

    def fail_after_outbox(*args, **kwargs):
        assert args[0].execute("SELECT COUNT(*) FROM wecom_outbox").fetchone()[0] == 1
        raise RuntimeError("simulated late transaction failure")

    monkeypatch.setattr(route, "remember", fail_after_outbox)
    with pytest.raises(RuntimeError, match="late transaction failure"):
        save(world, source=source)
    assert not outbox(world)
    assert not world.sql("SELECT * FROM business_entries")
    monkeypatch.setattr(route, "remember", original)


def test_http_runs_after_commit_outside_write_lock_with_maintenance_gate(world, monkeypatch):
    save(world)
    observations = []

    def acquire_from_other_thread():
        acquired = write_lock.acquire(timeout=1)
        if acquired:
            write_lock.release()
        return acquired

    def inspect_send(url, payload):
        with ThreadPoolExecutor(max_workers=1) as pool:
            assert pool.submit(acquire_from_other_thread).result(timeout=2)
        assert len(world.sql("SELECT * FROM business_entries")) == 1
        assert world.client.app.state.maintenance_gate.active
        observations.append(payload)

    monkeypatch.setattr(wecom, "send_message", inspect_send)
    wecom.WecomWorker(world.client.app).tick(now=world.now)
    assert len(observations) == 1
    assert not world.client.app.state.maintenance_gate.active


def test_worker_respects_maintenance_and_reads_new_database_generation(world_factory):
    old, restored = world_factory(), world_factory()
    save(old, amount=1111)
    save(restored, amount=2222)
    worker = wecom.WecomWorker(old.client.app)
    gate = old.client.app.state.maintenance_gate
    with gate.exclusive(object()):
        worker.tick(now=old.now)
        assert not old.sent
        old.client.app.state.settings = restored.settings
    worker.tick(now=old.now)
    assert len(old.sent) == 1
    assert "22.22" in old.sent[0]["markdown"]["content"]
    assert outbox(old)[0]["message_index"] == 0
    assert outbox(restored)[0]["message_index"] == 1


def test_business_submission_survives_send_failure_and_retries_stop_at_six(world, monkeypatch):
    calls = []

    def fail(url, payload):
        calls.append(payload)
        raise OSError("transport unavailable: " + WEBHOOK)

    monkeypatch.setattr(wecom, "send_message", fail)
    entry, _ = save(world)
    assert calls == []
    worker = wecom.WecomWorker(world.client.app)
    now = world.now
    for index in range(6):
        worker.tick(now=now)
        row = outbox(world)[0]
        assert row["attempts"] == index + 1
        assert row["last_error"] and "synthetic-test-key" not in row["last_error"]
        if index < 5:
            assert row["next_attempt_at"] == now + (60, 300, 900, 3600, 3600)[index]
            worker.tick(now=row["next_attempt_at"] - 1)
            assert len(calls) == index + 1
            now = row["next_attempt_at"]
    assert row["status"] == "failed"
    worker.tick(now=now + 100000)
    assert len(calls) == 6
    assert world.sql("SELECT amount_cents FROM business_entries WHERE id=?", (entry["id"],))[0]["amount_cents"] == 3025


def test_restart_resumes_failed_image_without_repeating_delivered_markdown(world, monkeypatch):
    save(world, pictures=[image_bytes()])
    calls = []

    def deliver(url, payload):
        calls.append(payload["msgtype"])
        if len(calls) == 2:
            raise OSError("temporary image failure")

    monkeypatch.setattr(wecom, "send_message", deliver)
    worker = wecom.WecomWorker(world.client.app)
    worker.tick(now=world.now)
    worker.tick(now=world.now + 1)
    row = outbox(world)[0]
    assert row["message_index"] == 1
    # A fresh worker only knows the persisted outbox, as after process restart.
    restarted = wecom.WecomWorker(world.client.app)
    restarted.tick(now=row["next_attempt_at"])
    assert calls == ["markdown", "image", "image"]
    assert outbox(world)[0]["status"] == "sent"


def test_same_second_new_entry_cannot_interrupt_refund_image_sequence(world):
    source = world.schedule()
    save(world, source=source, amount=1111, pictures=[image_bytes(color="red")])
    world.sql("UPDATE wecom_outbox SET id='wc_z'")
    worker = wecom.WecomWorker(world.client.app)
    worker.tick(now=world.now)
    assert len(world.sent) == 1 and "11.11" in world.sent[0]["markdown"]["content"]

    # A new UUID may sort before the partially delivered row in the same second.
    save(world, source=source, amount=2222, pictures=[image_bytes(color="blue")])
    world.sql("UPDATE wecom_outbox SET id='wc_a' WHERE id!='wc_z'")
    assert len({row["created_at"] for row in outbox(world)}) == 1
    for _ in range(3):
        worker.tick(now=world.now)
    assert [item["msgtype"] for item in world.sent] == ["markdown", "image", "markdown", "image"]
    assert "22.22" in world.sent[2]["markdown"]["content"]
    assert world.sent[1] == wecom.prepare_image(image_bytes(color="red"))
    assert world.sent[3] == wecom.prepare_image(image_bytes(color="blue"))
    assert all(row["status"] == "sent" for row in outbox(world))


def test_corrupt_image_does_not_prevent_later_images(world):
    entry, _ = save(world, pictures=[image_bytes(), image_bytes(color="blue")])
    first = world.sql("SELECT * FROM proof_files WHERE id=?", (entry["fileIds"][0],))[0]
    (world.settings.proof_dir / f"{first['id']}.{first['extension']}").write_bytes(b"corrupt image")
    worker = wecom.WecomWorker(world.client.app)
    for offset in range(4):
        worker.tick(now=world.now + offset)
    row = outbox(world)[0]
    assert row["status"] == "partial"
    assert [item["msgtype"] for item in world.sent] == ["markdown", "image"]
    assert json.loads(row["payload_json"])["imageErrors"]


def test_image_http_exhaustion_skips_only_that_image(world, monkeypatch):
    save(world, pictures=[image_bytes(), image_bytes(color="blue")])
    calls = []

    def send(url, payload):
        calls.append(payload)
        if 2 <= len(calls) <= 7:
            raise wecom.DeliveryError("图片发送失败")

    monkeypatch.setattr(wecom, "send_message", send)
    worker = wecom.WecomWorker(world.client.app)
    worker.tick(now=world.now)
    now = world.now
    for _ in range(6):
        worker.tick(now=now)
        now = outbox(world)[0]["next_attempt_at"]
    assert outbox(world)[0]["message_index"] == 2
    worker.tick(now=now)
    row = outbox(world)[0]
    assert len(calls) == 8 and row["status"] == "partial"
    assert [item["msgtype"] for item in calls] == ["markdown"] + ["image"] * 7
    assert calls[-1]["image"]["md5"] != calls[1]["image"]["md5"]
    assert len(json.loads(row["payload_json"])["imageErrors"]) == 1


@pytest.mark.parametrize("fmt", ["PNG", "JPEG", "WEBP"])
def test_images_encode_valid_jpg_or_png_with_exact_base64_and_md5(fmt):
    result = wecom.prepare_image(image_bytes(fmt=fmt))
    assert result["msgtype"] == "image"
    image = result["image"]
    decoded = base64.b64decode(image["base64"], validate=True)
    assert len(decoded) <= 2 * 1024 * 1024
    assert image["md5"] == hashlib.md5(decoded).hexdigest()
    with Image.open(io.BytesIO(decoded)) as picture:
        assert picture.format in {"PNG", "JPEG"}
        picture.verify()


def test_oversized_image_is_compressed_below_wecom_limit():
    size = (1200, 1200)
    pixels = random.Random(7009).randbytes(size[0] * size[1] * 3)
    stream = io.BytesIO()
    Image.frombytes("RGB", size, pixels).save(stream, format="PNG")
    payload = stream.getvalue()
    assert len(payload) > 2 * 1024 * 1024
    result = wecom.prepare_image(payload)["image"]
    decoded = base64.b64decode(result["base64"], validate=True)
    assert len(decoded) <= 2 * 1024 * 1024
    assert result["md5"] == hashlib.md5(decoded).hexdigest()
    with Image.open(io.BytesIO(decoded)) as picture:
        assert picture.format in {"PNG", "JPEG"}
        picture.verify()


def test_group_rate_limit_is_shared_by_refunds_and_daily_summaries(world):
    with closing(connect_db(world.path)) as conn, write_tx(conn):
        for index in range(21):
            wecom._enqueue(conn, event_key=f"rate-limit:{index}",
                           kind="refund" if index < 20 else "daily_summary",
                           messages=[{"msgtype": "markdown", "markdown": {"content": f"通知 {index}"}}],
                           now=world.now)
    now = max(row["next_attempt_at"] for row in outbox(world))
    clock = [now]
    worker = wecom.WecomWorker(world.client.app, rate_clock=lambda: clock[0])
    for _ in range(21):
        worker.tick(now=now)
    assert len(world.sent) == 20
    assert sum(row["status"] == "sent" for row in outbox(world)) == 20
    clock[0] = now + 61
    worker.tick(now=clock[0])
    assert len(world.sent) == 21
    assert all(row["status"] == "sent" for row in outbox(world))


def test_daily_totals_use_confirmed_target_shift_day_and_active_shifts(world):
    source = world.schedule(shops=["A", "B", "C"])
    overnight = world.schedule(date="2026-12-02", slot="overnight", shops=["A", "B"])
    prior = world.schedule(date="2026-12-01", shops=["A"])
    cancelled = world.schedule(date="2026-12-02", slot="afternoon", shops=["A"])
    for shop, kind, amount in [("A", "transfer", 10001), ("A", "afterSales", 2002),
                               ("A", "cost", 303), ("B", "transfer", 404), ("B", "cost", 505)]:
        entry, _ = save(world, source=source, target=overnight, shop=shop, kind=kind, amount=amount,
                        occurred_at="2026-12-03T01:30:00+08:00")
        world.sql("UPDATE business_entries SET checked_status='confirmed' WHERE id=?", (entry["id"],))
    # These records must not leak into the notification's reporting day.
    save(world, source=source, kind="cost", amount=99999)  # pending
    for target in (prior, cancelled):
        entry, _ = save(world, source=source, target=target, kind="transfer", amount=88888)
        world.sql("UPDATE business_entries SET checked_status='confirmed' WHERE id=?", (entry["id"],))
    world.sql("UPDATE schedules SET status='cancelled' WHERE id=?", (cancelled["id"],))
    assert enqueue_daily(world, "2026-12-02T22:00:00+08:00")
    row = outbox(world)[0]
    text = json.loads(row["payload_json"])["messages"][0]["markdown"]["content"]
    for value in ("2026-12-02", "店A", "店B", "100.01", "20.02", "3.03", "4.04", "5.05", "104.05", "8.08"):
        assert value in text
    assert "店C" not in text
    assert "999.99" not in text and "888.88" not in text
    assert "私密" not in text


def test_daily_due_time_idempotency_and_startup_catchup_only_today(world):
    assert enqueue_daily(world, "2026-12-02T21:59:59+08:00") is None
    first = enqueue_daily(world, "2026-12-02T22:00:00+08:00")
    assert first
    assert enqueue_daily(world, "2026-12-02T23:00:00+08:00") is None
    assert len(outbox(world)) == 1
    worker = wecom.WecomWorker(world.client.app)
    worker.tick(now=at("2026-12-04T23:10:00+08:00"))
    rows = outbox(world)
    assert len(rows) == 2
    assert any("2026-12-04" in row["payload_json"] for row in rows)
    assert all("2026-12-03" not in row["payload_json"] for row in rows)
    wecom.WecomWorker(world.client.app).tick(now=at("2026-12-04T23:11:00+08:00"))
    assert len(outbox(world)) == 2


def test_custom_daily_time_uses_shanghai_and_skips_no_previous_dates(world_factory):
    world = world_factory(summary_time="19:30")
    assert enqueue_daily(world, "2026-12-02T11:29:59+00:00") is None
    assert enqueue_daily(world, "2026-12-02T11:30:00+00:00")
    assert len(outbox(world)) == 1
    assert "2026-12-02" in outbox(world)[0]["payload_json"]


def test_daily_failure_reuses_same_queue_row(world, monkeypatch):
    now = at("2026-12-02T22:00:00+08:00")
    monkeypatch.setattr(wecom, "send_message", lambda *_: (_ for _ in ()).throw(OSError("offline")))
    worker = wecom.WecomWorker(world.client.app)
    worker.tick(now=now)
    before = outbox(world)[0]
    assert before["attempts"] == 1
    worker.tick(now=now + 30)
    assert outbox(world) == [before]
    monkeypatch.setattr(wecom, "send_message", lambda _, payload: world.sent.append(payload))
    worker.tick(now=before["next_attempt_at"])
    rows = outbox(world)
    assert len(rows) == 1 and rows[0]["id"] == before["id"] and rows[0]["status"] == "sent"


def test_notification_migration_preserves_payroll_defaults_and_unique_events(tmp_path):
    from app.core.migrate import migrate
    with closing(connect_db(tmp_path / "upgrade.sqlite3")) as conn:
        migrate(conn, target_version=8)
        conn.execute("UPDATE payroll_settings SET rate_bp=7000,ad_morning_cents=1234,version=5")
        before_columns = [tuple(row) for row in conn.execute("PRAGMA table_info(payroll_settings)")]
        assert migrate(conn) == [9, 10, 11, 12, 13, 14, 15, 16]
        assert migrate(conn) == []
        row = conn.execute("SELECT * FROM payroll_settings").fetchone()
        assert (row["rate_bp"], row["ad_morning_cents"], row["version"]) == (7000, 1234, 5)
        assert [tuple(row) for row in conn.execute("PRAGMA table_info(payroll_settings)")] == before_columns
        assert not any(key.startswith("wecom_") for key in row.keys())
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute("INSERT INTO wecom_outbox(id,event_key,kind,payload_json,next_attempt_at,created_at) "
                         "VALUES('invalid','invalid','unknown','{}',0,0)")


def test_environment_configuration_only_exposes_presence(monkeypatch):
    monkeypatch.setenv("PAYDESK_WECOM_WEBHOOK_URL", WEBHOOK)
    monkeypatch.setenv("PAYDESK_WECOM_DAILY_SUMMARY_TIME", "21:45")
    settings = Settings.from_env()
    assert settings.wecom_webhook_url.get_secret_value() == WEBHOOK
    assert settings.wecom_daily_summary_time == "21:45"
    assert "synthetic-test-key" not in repr(settings)


@pytest.mark.parametrize("value", ["24:00", "22:60", "9:00", "garbage"])
def test_invalid_summary_time_is_rejected(value):
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        Settings(wecom_daily_summary_time=value)


def test_lifespan_starts_after_migration_and_stops_worker(tmp_path, monkeypatch):
    events = []

    class FakeWorker:
        def stop(self):
            events.append("stopped")

    def start(app):
        with closing(connect_db(app.state.settings.db_path)) as conn:
            assert conn.execute("SELECT COUNT(*) FROM wecom_outbox").fetchone()[0] == 0
        events.append("started")
        return FakeWorker()

    monkeypatch.setattr(wecom, "start_worker", start)
    with TestClient(create_app(Settings(db_path=tmp_path / "lifecycle.sqlite3", wecom_webhook_url=WEBHOOK))):
        assert events == ["started"]
    assert events == ["started", "stopped"]


def test_http_transport_success_checks_json_ack_without_real_network(monkeypatch):
    requests = []

    class FakeOpener:
        def open(self, request, timeout):
            requests.append((request, timeout))
            return io.BytesIO(b'{"errcode":0,"errmsg":"ok"}')

    monkeypatch.setattr(wecom, "build_opener", lambda *_: FakeOpener())
    payload = {"msgtype": "markdown", "markdown": {"content": "中文测试"}}
    wecom.send_message(WEBHOOK, payload)
    request, timeout = requests[0]
    assert request.get_method() == "POST" and timeout == 5
    assert json.loads(request.data) == payload
    assert request.get_header("Content-type") == "application/json"


@pytest.mark.parametrize("response", [
    b'{"errcode":93000,"errmsg":"synthetic-test-key"}',
    b'{"errmsg":"synthetic-test-key"}',
    b'{"errcode":false}', b"invalid synthetic-test-key", b"[]",
])
def test_http_transport_rejects_wecom_errors_and_invalid_ack_without_leaking_key(monkeypatch, response):
    class FakeOpener:
        def open(self, *args, **kwargs):
            return io.BytesIO(response)

    monkeypatch.setattr(wecom, "build_opener", lambda *_: FakeOpener())
    with pytest.raises(wecom.DeliveryError) as error:
        wecom.send_message(WEBHOOK, {"msgtype": "text", "text": {"content": "test"}})
    assert "synthetic-test-key" not in str(error.value)


@pytest.mark.parametrize("error", [HTTPError(WEBHOOK, 500, WEBHOOK, {}, None), URLError(WEBHOOK), TimeoutError(WEBHOOK)])
def test_http_transport_redacts_network_errors(monkeypatch, error):
    class FakeOpener:
        def open(self, *args, **kwargs):
            raise error

    monkeypatch.setattr(wecom, "build_opener", lambda *_: FakeOpener())
    with pytest.raises(wecom.DeliveryError) as result:
        wecom.send_message(WEBHOOK, {"msgtype": "text", "text": {"content": "test"}})
    assert "synthetic-test-key" not in str(result.value)
    assert "https://" not in str(result.value)


@pytest.fixture
def cli(tmp_path, monkeypatch):
    data_dir = tmp_path / "must-not-create"
    monkeypatch.setenv("PAYDESK_ENV", "dev")
    monkeypatch.setenv("PAYDESK_DATA_DIR", str(data_dir))
    monkeypatch.setenv("PAYDESK_DB_PATH", str(data_dir / "cli.sqlite3"))
    monkeypatch.setenv("PAYDESK_WECOM_WEBHOOK_URL", WEBHOOK)
    monkeypatch.setenv("PAYDESK_WECOM_DAILY_SUMMARY_TIME", "22:00")

    def forbidden(*args, **kwargs):
        pytest.fail("CLI must not create a database, enqueue an event or start a worker")

    monkeypatch.setattr(wecom, "connect_db", forbidden)
    monkeypatch.setattr(wecom, "start_worker", forbidden)
    monkeypatch.setattr(wecom, "_enqueue", forbidden)
    script = Path(__file__).resolve().parents[3] / "scripts" / "send_wecom_test.py"
    spec = importlib.util.spec_from_file_location("paydesk_send_wecom_test", script)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module, data_dir


def test_cli_sends_one_mocked_request_and_reports_vendor_acceptance(cli, monkeypatch, capsys):
    module, data_dir = cli
    requests = []

    class FakeOpener:
        def open(self, request, timeout):
            requests.append(request)
            assert request.full_url == WEBHOOK
            return io.BytesIO(b'{"errcode":0,"errmsg":"ok"}')

    monkeypatch.setattr(wecom, "build_opener", lambda *_: FakeOpener())
    assert module.main() == 0
    output = capsys.readouterr()
    assert "已接收" in output.out and "群" in output.out
    assert "synthetic-test-key" not in output.out + output.err
    assert len(requests) == 1
    assert json.loads(requests[0].data)["msgtype"] == "text"
    assert not data_dir.exists()


@pytest.mark.parametrize("failure", ["errcode", "network"])
def test_cli_failure_exits_nonzero_without_exposing_webhook(cli, monkeypatch, capsys, failure):
    module, data_dir = cli

    class FakeOpener:
        def open(self, *args, **kwargs):
            if failure == "network":
                raise OSError(WEBHOOK)
            return io.BytesIO(b'{"errcode":93000,"errmsg":"synthetic-test-key"}')

    monkeypatch.setattr(wecom, "build_opener", lambda *_: FakeOpener())
    assert module.main() == 1
    output = capsys.readouterr()
    assert "失败" in output.out + output.err
    assert "synthetic-test-key" not in output.out + output.err
    assert "https://" not in output.out + output.err
    assert not data_dir.exists()


@pytest.mark.parametrize("configuration", ["missing", "blank", "invalid-time"])
def test_cli_missing_or_invalid_configuration_never_sends(cli, monkeypatch, capsys, configuration):
    module, data_dir = cli
    if configuration == "missing":
        monkeypatch.delenv("PAYDESK_WECOM_WEBHOOK_URL")
    elif configuration == "blank":
        monkeypatch.setenv("PAYDESK_WECOM_WEBHOOK_URL", "   ")
    else:
        monkeypatch.setenv("PAYDESK_WECOM_DAILY_SUMMARY_TIME", "invalid synthetic-test-key")

    def forbidden(*args, **kwargs):
        pytest.fail("Invalid CLI configuration must not send HTTP")

    monkeypatch.setattr(wecom, "build_opener", forbidden)
    assert module.main() == 2
    output = capsys.readouterr()
    assert "配置" in output.out + output.err
    assert "synthetic-test-key" not in output.out + output.err
    assert not data_dir.exists()
