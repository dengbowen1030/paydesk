"""Notification worker, routing, bootstrap and recovery. No outbound HTTP."""
from contextlib import closing
import io
import json
import sqlite3
import zipfile

from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings
from app.core.db import connect_db
from app.core.errors import AppError
from app.core.locks import write_tx
from app.core.migrate import migrate
from app.main import create_app
from app.services import wecom
from app.services.wecom_keys import provision_primary
from m2_helpers import M2World
from m3_helpers import image_bytes
from test_m5_backups import make_backup, package, preview
from test_wecom_notifications import WEBHOOK, outbox, save, world, world_factory


def test_first_bot_stays_scoped_and_does_not_reactivate_disabled_routes(tmp_path, monkeypatch):
    monkeypatch.setattr(wecom, "start_worker", lambda app: None)
    settings = Settings(db_path=tmp_path / "primary.sqlite3")
    provision_primary(settings, WEBHOOK)
    with pytest.raises(AppError):
        provision_primary(settings, WEBHOOK)
    assert not settings.db_path.exists()
    with TestClient(create_app(settings)), closing(connect_db(settings.db_path)) as db:
        assert wecom.list_bots(db, settings)[0]["configured"]
        assert wecom.read_config(db, settings)["routes"] == {
            "refund": "bot_primary", "daily_summary": "bot_primary", "salary_transfer": None,
            "review_extras": None, "alert": None,
        }
        db.execute("UPDATE wecom_config SET routes_json='{}',version=version+1")
        assert WEBHOOK not in "".join(db.iterdump())
    other = Settings(db_path=tmp_path / "unrelated.sqlite3")
    with TestClient(create_app(other)), closing(connect_db(other.db_path)) as db:
        assert wecom.list_bots(db, other) == []
    with TestClient(create_app(settings)), closing(connect_db(settings.db_path)) as db:
        assert not any(wecom.read_config(db, settings)["routes"].values())


def test_unreadable_first_bot_does_not_block_startup_or_consume_setup(tmp_path, monkeypatch, caplog):
    monkeypatch.setattr(wecom, "start_worker", lambda app: None)
    settings = Settings(db_path=tmp_path / "primary.sqlite3")
    provision_primary(settings, WEBHOOK)
    with monkeypatch.context() as ctx:
        ctx.setattr("app.services.wecom_keys.read_webhook", lambda *_: None)
        with TestClient(create_app(settings)), closing(connect_db(settings.db_path)) as db:
            assert wecom.list_bots(db, settings) == []
            assert not any(wecom.read_config(db, settings)["routes"].values())
    assert "跳过初始企业微信机器人登记" in caplog.text and WEBHOOK not in caplog.text
    with TestClient(create_app(settings)), closing(connect_db(settings.db_path)) as db:
        assert wecom.read_config(db, settings)["routes"]["refund"] == "bot_primary"


def test_old_notification_migration_preserves_cursor_and_dedup():
    with closing(sqlite3.connect(":memory:", isolation_level=None)) as db:
        migrate(db, target_version=15)
        db.execute("""INSERT INTO wecom_outbox
                   (id,event_key,kind,payload_json,attempts,message_index,next_attempt_at,created_at)
                   VALUES ('w','refund:42','refund','{}',3,1,500,100)""")
        assert migrate(db) == [16]
        assert db.execute("SELECT subject,bot_id,attempts,message_index,next_attempt_at FROM wecom_outbox").fetchone() == (
            "refund:42", "env", 3, 1, 500)
        with write_tx(db):
            assert wecom._enqueue(db, event_key="refund:42", kind="refund", messages=[], now=101) is None


def test_partial_manual_retry_only_replays_missing_images(world):
    entry, _ = save(world, pictures=[image_bytes(), image_bytes(color="blue"), image_bytes(color="green")])
    files = []
    for i in (0, 2):
        row = world.sql("SELECT * FROM proof_files WHERE id=?", (entry["fileIds"][i],))[0]
        path = world.settings.proof_dir / f"{row['id']}.{row['extension']}"
        files.append((path, path.read_bytes()))
        path.write_bytes(b"broken")
    worker = wecom.WecomWorker(world.client.app)
    for _ in range(4):
        worker.tick(now=world.now)
    original = outbox(world)[0]
    assert original["status"] == "partial"
    assert world.sent == [world.sent[0], wecom.prepare_image(image_bytes(color="blue"))]
    for path, payload in files:
        path.write_bytes(payload)
    with closing(connect_db(world.path)) as conn, write_tx(conn):
        wecom.retry_record(conn, world.settings, original, world.now)
    for _ in range(3):
        worker.tick(now=world.now)
    assert world.sent[2:] == [wecom.prepare_image(payload) for _, payload in files]
    assert outbox(world)[0]["status"] == "sent" and outbox(world)[0]["retry_count"] == 1


def test_terminal_failure_emits_one_redacted_alert_without_recursion(world, monkeypatch):
    destination = WEBHOOK + "-operations"
    ref = wecom.store_webhook(world.settings, destination)
    world.sql("INSERT INTO wecom_bots VALUES('ops','运维',1,?)", (ref,))
    world.sql("UPDATE wecom_config SET routes_json=?", (json.dumps({"refund": "env", "alert": "ops"}),))
    save(world, amount=9999)
    calls = []

    def reject(url, message):
        calls.append((url, message))
        raise TimeoutError("masked")

    monkeypatch.setattr(wecom, "send_message", reject)
    worker = wecom.WecomWorker(world.client.app)
    for index in (0, 1):
        for _ in range(6):
            assert worker.tick(now=outbox(world)[index]["next_attempt_at"])
    assert [c[0] for c in calls] == [WEBHOOK] * 6 + [destination] * 6
    assert [(r["kind"], r["status"]) for r in outbox(world)] == [("refund", "failed"), ("alert", "failed")]
    assert "99.99" not in outbox(world)[1]["payload_json"] and "synthetic" not in outbox(world)[1]["payload_json"]


def test_rate_limit_does_not_starve_another_bot(world, monkeypatch):
    other = WEBHOOK + "-second"
    calls = []
    monkeypatch.setattr(wecom, "send_message", lambda url, msg: calls.append(url))
    world.sql("INSERT INTO wecom_bots VALUES('other','第二群',1,?)", (wecom.store_webhook(world.settings, other),))
    world.sql("UPDATE wecom_config SET routes_json=?", (json.dumps({"refund": "env", "review_extras": "other"}),))
    with closing(connect_db(world.path)) as conn, write_tx(conn):
        for index in range(22):
            wecom.queue_event(conn, world.settings, event_key=f"test:{index}",
                              kind="refund" if index < 21 else "review_extras",
                              messages=[{"msgtype":"text","text":{"content":"sample"}}], now=world.now)
    worker = wecom.WecomWorker(world.client.app, rate_clock=lambda: 1)
    for _ in range(21):
        assert worker.tick(now=world.now)
    assert calls == [WEBHOOK] * 20 + [other]
    assert not worker.tick(now=world.now)


def test_restore_disables_automatic_delivery_and_does_not_copy_credentials(tmp_path, monkeypatch):
    settings = Settings(data_dir=tmp_path)
    provision_primary(settings, WEBHOOK)
    monkeypatch.setattr(wecom, "start_worker", lambda app: None)
    with TestClient(create_app(settings)) as client:
        w = M2World(client, employees=1)
        with closing(connect_db(w.path)) as db, write_tx(db):
            wecom.queue_test(db, settings, "bot_primary", 1)
        content = package(w, make_backup(w))
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            assert not any(".wecom-keys" in name for name in archive.namelist())
            assert WEBHOOK.encode() not in archive.read("database.sqlite3")
        checked = preview(w, content)
        assert checked.status_code == 200
        applied = w.call("m0", "POST", "/backups/restore/" + checked.json()["id"] + "/apply",
                         {"version": 1, "reason": "通知恢复验证"})
        assert applied.status_code == 200, applied.text
        current = client.app.state.settings
        with closing(connect_db(current.db_path)) as db:
            assert not any(wecom.read_config(db, current)["routes"].values())
            assert not wecom.list_bots(db, current)[0]["enabled"]
            assert db.execute("SELECT status FROM wecom_outbox").fetchone()[0] == "cancelled"
