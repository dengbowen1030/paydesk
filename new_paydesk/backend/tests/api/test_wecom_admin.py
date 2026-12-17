"""Manager-side WeCom administration. Isolated credentials, no outbound traffic."""
from contextlib import closing
from datetime import datetime
import json
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.db import connect_db
from app.core.locks import write_tx
from app.main import create_app
from app.services import wecom
from m2_helpers import M2World, assert_error


URL = "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=synthetic-wecom-test-key"
ROUTES = dict.fromkeys(("refund", "salary_transfer", "review_extras", "daily_summary", "alert"))
BOT = {"version": 0, "name": "  运营通知  ", "enabled": True, "webhookUrl": URL}


@pytest.fixture
def world(tmp_path, monkeypatch, request):
    settings = Settings(data_dir=tmp_path, wecom_webhook_url=getattr(request, "param", None))
    # Keep real worker startup but drive ticks explicitly without a background thread.
    monkeypatch.setattr(wecom.WecomWorker, "start", lambda worker: None)
    monkeypatch.setattr(wecom, "send_message", lambda *args: pytest.fail("unexpected network request"))
    with TestClient(create_app(settings)) as client:
        yield M2World(client, employees=1)


def post(world, path, body, key=None):
    result = world.call("m0", "POST", "/wecom/" + path, body, key)
    assert result.status_code == 200, result.text
    return result.json()


def get(world, path="config"):
    result = world.call("m1", "GET", "/wecom/" + path)
    assert result.status_code == 200, result.text
    assert result.headers["Cache-Control"] == "no-store"
    return result.json()


def test_wecom_management_requires_approved_manager_csrf_and_intent(world):
    for path in ("/wecom/config", "/wecom/records"):
        assert_error(world.client.get("/api/v1" + path), "AUTH_REQUIRED", 401)
        assert_error(world.call("e0", "GET", path), "FORBIDDEN", 403)
    for endpoint in ("config", "bots", "bots/env/test", "records/id/retry"):
        path = "/wecom/" + endpoint
        assert_error(world.call("e0", "POST", path, {}), "FORBIDDEN", 403)
        credentials = world.headers["m0"]
        assert_error(world.client.post("/api/v1" + path, json={}, headers=credentials), "VALIDATION_ERROR", 422)
        headers = {**credentials, "X-CSRF-Token": "invalid", "X-Request-Id": uuid4().hex}
        assert_error(world.client.post("/api/v1" + path, json={}, headers=headers), "CSRF_INVALID", 403)
    assert not world.sql("SELECT * FROM wecom_bots")
    assert not world.sql("SELECT * FROM wecom_outbox")


def test_bot_secret_is_write_only_even_on_replay_rotation_and_validation_failure(world, caplog):
    assert get(world) == {"version": 0, "summaryTime": "22:00", "routes": ROUTES, "bots": [], "failureCount": 0}
    key = uuid4().hex
    result = post(world, "bots", BOT, key)
    bot = result["bots"][0]
    assert bot == {"id": bot["id"], "name": "运营通知", "source": "managed", "enabled": True, "configured": True}
    assert bot["id"].startswith("bot_") and result["version"] == 1
    assert post(world, "bots", BOT, key) == result == get(world)
    rotated = dict(BOT, webhookUrl=URL + "-rotated")
    assert_error(world.call("m0", "POST", "/wecom/bots", rotated, key), "VERSION_CONFLICT")
    assert_error(world.call("m1", "POST", "/wecom/bots", BOT), "VERSION_CONFLICT")
    reference = world.sql("SELECT secret_ref FROM wecom_bots")[0]["secret_ref"]
    rename = {"version": 1, "id": bot["id"], "name": "退款通知", "enabled": True}
    assert post(world, "bots", rename)["bots"][0]["name"] == "退款通知"
    assert world.sql("SELECT secret_ref FROM wecom_bots")[0]["secret_ref"] == reference
    changed = post(world, "bots", dict(rename, version=2, webhookUrl=URL + "-rotated"))
    assert changed["version"] == 3 and changed["bots"][0]["configured"]
    assert world.sql("SELECT secret_ref FROM wecom_bots")[0]["secret_ref"] != reference
    invalid = world.call("m0", "POST", "/wecom/bots", dict(rename, version=3, webhookUrl=URL + "&x=1"))
    assert_error(invalid, "VALIDATION_ERROR", 422)
    logs = world.sql("SELECT * FROM audit_logs WHERE action LIKE 'wecom.%'")
    assert len(logs) == 3 and json.loads(logs[-1]["before_json"])["version"] == 2
    public = json.dumps([get(world), result, logs, world.sql("SELECT * FROM idempotency_keys")])
    assert reference not in public and "webhookUrl" not in public
    assert "synthetic-wecom-test-key" not in public + invalid.text + caplog.text
    assert b"synthetic-wecom-test-key" not in world.path.read_bytes()


def test_invalid_bot_input_cannot_change_configuration(world):
    for change in ({"name": " "}, {"name": "甲" * 51}, {"name": "错误\n名称"}, {"name": URL},
                   {"enabled": "true"}, {"webhookUrl": None}, {"webhookUrl": " "},
                   {"webhookUrl": URL.replace("https:", "http:")},
                   {"webhookUrl": URL.replace(".com/", ".com.example/")}, {"webhookUrl": URL + "#fragment"},
                   {"webhookUrl": URL + "&key=other"}, {"webhookUrl": URL + "/invalid"}):
        response = world.call("m0", "POST", "/wecom/bots", {**BOT, **change})
        assert_error(response, "VALIDATION_ERROR", 422)
        assert "synthetic-wecom-test-key" not in response.text
    assert_error(world.call("m0", "POST", "/wecom/bots", dict(BOT, id="missing")), "NOT_FOUND", 404)
    assert get(world)["version"] == 0 and not world.sql("SELECT * FROM idempotency_keys")


@pytest.mark.parametrize("world", [URL], indirect=True)
def test_environment_bot_read_only_and_route_defaults_preserved_until_changed(world):
    original = get(world)
    env = original["bots"][0]
    assert env["id"] == "env" and env["source"] == "environment" and env["configured"]
    assert original["routes"] == dict(ROUTES, refund="env", daily_summary="env")
    assert_error(world.call("m0", "POST", "/wecom/bots", dict(BOT, id="env")), "FORBIDDEN", 403)
    created = post(world, "bots", BOT)
    assert created["routes"] == original["routes"] and len(created["bots"]) == 2
    assert world.sql("SELECT routes_json FROM wecom_config")[0]["routes_json"] is None
    assert post(world, "config", {"version": 1, "summaryTime": "00:00", "routes": ROUTES})["routes"] == ROUTES
    assert get(world)["routes"] == ROUTES and "synthetic-wecom-test-key" not in json.dumps(get(world))


def test_routes_share_version_with_bot_edits_and_disable_removes_only_own_bindings(world):
    first = post(world, "bots", BOT)["bots"][0]["id"]
    second = dict(BOT, version=1, name="值班提醒", webhookUrl=URL + "-second")
    assert_error(world.call("m0", "POST", "/wecom/bots", dict(BOT, version=1)), "VALIDATION_ERROR", 422)
    other = next(bot["id"] for bot in post(world, "bots", second)["bots"] if bot["id"] != first)
    routes = dict(ROUTES, refund=first, daily_summary=other, alert=other, salary_transfer=first, review_extras=first)
    update = {"version": 2, "summaryTime": "21:45", "routes": routes}
    for change in ({"summaryTime": "24:00"}, {"summaryTime": "1:00"}, {"routes": {}},
                   {"routes": dict(routes, alert="missing")}, {"routes": dict(routes, unauthorized=first)}):
        assert_error(world.call("m0", "POST", "/wecom/config", {**update, **change}), "VALIDATION_ERROR", 422)
    saved = post(world, "config", update)
    assert saved == get(world) and saved["routes"] == routes and saved["summaryTime"] == "21:45"
    assert_error(world.call("m1", "POST", "/wecom/config", update), "VERSION_CONFLICT")
    disabled = post(world, "bots", {"id": first, "name": "运营通知", "version": 3, "enabled": False})
    assert disabled["version"] == 4 and disabled["routes"] == dict(ROUTES, alert=other, daily_summary=other)
    assert_error(world.call("m0", "POST", "/wecom/config", dict(update, version=4)), "VALIDATION_ERROR", 422)
    # Simulate a restore on a machine without this installation's external key.
    world.sql("UPDATE wecom_bots SET secret_ref=? WHERE id=?", ("0" * 32, other))
    assert not next(bot["configured"] for bot in get(world)["bots"] if bot["id"] == other)
    invalid = dict(update, version=4, routes=disabled["routes"])
    assert_error(world.call("m0", "POST", "/wecom/config", invalid), "VALIDATION_ERROR", 422)
    assert post(world, "config", dict(invalid, routes=ROUTES))["routes"] == ROUTES


def test_connection_check_and_manual_retry_are_idempotent_queue_actions(world):
    bot_id = post(world, "bots", dict(BOT, enabled=False))["bots"][0]["id"]
    endpoint = f"bots/{bot_id}/test"
    assert_error(world.call("m0", "POST", "/wecom/" + endpoint, {"text": "arbitrary"}), "VALIDATION_ERROR", 422)
    test_key = uuid4().hex
    queued = post(world, endpoint, {}, test_key)
    assert post(world, endpoint, {}, test_key) == queued
    pending = get(world, "records")
    assert pending["total"] == 1 and pending["failureCount"] == 0
    record = pending["items"][0]
    assert record["id"] == queued["id"] and record["kind"] == "test" and record["botId"] == bot_id
    assert record["status"] == "pending" and not record["canRetry"] and record["sentAt"] is None
    assert datetime.fromisoformat(record["nextAttemptAt"]).tzinfo and datetime.fromisoformat(record["createdAt"]).tzinfo
    retry = f"records/{queued['id']}/retry"
    assert_error(world.call("m0", "POST", "/wecom/" + retry, {}), "BUSINESS_CONFLICT")
    world.sql("UPDATE wecom_outbox SET status='failed',attempts=6,last_error='超时'")
    failed = get(world, "records")
    assert failed["failureCount"] == get(world)["failureCount"] == 1
    assert failed["items"][0]["canRetry"] and failed["items"][0]["nextAttemptAt"] is None
    key = uuid4().hex
    assert post(world, retry, {}, key) == post(world, retry, {}, key) == queued
    new = get(world, "records")
    assert new["total"] == 1 and new["failureCount"] == 0
    retried = new["items"][0]
    assert retried["retryCount"] == 1 and retried["attempts"] == 0 and retried["status"] == "pending"
    assert len(world.sql("SELECT * FROM audit_logs WHERE action='wecom.record.retry'")) == 1
    assert_error(world.call("m0", "POST", "/wecom/records/unknown/retry", {}), "NOT_FOUND", 404)


def test_first_bot_activates_worker_and_daily_summary_honors_new_time_and_destination(world, monkeypatch):
    sent = []
    monkeypatch.setattr(wecom, "send_message", lambda url, message: sent.append((url, message)))
    assert world.client.app.state.wecom_worker is None
    first = post(world, "bots", BOT)["bots"][0]["id"]
    worker = world.client.app.state.wecom_worker
    assert isinstance(worker, wecom.WecomWorker)
    second = dict(BOT, name="日报", webhookUrl=URL + "-second", version=1)
    other = next(bot["id"] for bot in post(world, "bots", second)["bots"] if bot["id"] != first)
    assert world.client.app.state.wecom_worker is worker
    config = {"version": 2, "summaryTime": "21:45", "routes": dict(ROUTES, daily_summary=other)}
    post(world, "config", config)
    cutoff = int(datetime.fromisoformat("2026-12-16T21:45:00+08:00").timestamp())
    assert not worker.tick(now=cutoff - 1) and not sent
    assert worker.tick(now=cutoff) and sent[0][0] == URL + "-second"
    post(world, "config", dict(config, version=3, routes=dict(ROUTES, daily_summary=first)))
    assert not worker.tick(now=cutoff + 1)  # No second summary on the same day.
    assert worker.tick(now=cutoff + 86400) and sent[1][0] == URL
    history = get(world, "records?status=sent&kind=daily_summary")
    assert history["total"] == len(sent) == 2
    assert [item["botId"] for item in history["items"]] == [first, other]
    assert all(item["sentAt"] and not item["nextAttemptAt"] and not item["canRetry"] for item in history["items"])


@pytest.mark.parametrize("action", ["unbind", "rotate", "disable"])
def test_reconfiguring_bot_cancels_pending_events_and_prevents_rerouting_failures(world, action):
    bot_id = post(world, "bots", BOT)["bots"][0]["id"]
    config = {"version": 1, "summaryTime": "17:00", "routes": dict(ROUTES, refund=bot_id, review_extras=bot_id)}
    post(world, "config", config)
    with closing(connect_db(world.path)) as conn, write_tx(conn):
        for kind in ("refund_update", "review_extras"):
            assert wecom.queue_event(conn, world.client.app.state.settings, event_key=kind, kind=kind, now=100,
                                     messages=[{"msgtype": "markdown", "markdown": {"content": "### 测试"}}])
    world.sql("UPDATE wecom_outbox SET status='failed',attempts=6 WHERE kind='review_extras'")
    failed = get(world, "records?status=failed")["items"][0]
    assert failed["canRetry"]

    if action == "unbind":
        post(world, "config", dict(config, version=2, routes=ROUTES))
    else:
        change = {"enabled": False} if action == "disable" else {"webhookUrl": URL + "-next"}
        post(world, "bots", {"version": 2, "id": bot_id, "enabled": True, "name": "新机器人", **change})
    history = get(world, "records")
    assert {item["status"] for item in history["items"]} == {"failed", "cancelled"}
    assert all(item["botName"] == "运营通知" and not item["canRetry"] for item in history["items"])
    assert_error(world.call("m1", "POST", f"/wecom/records/{failed['id']}/retry", {}), "BUSINESS_CONFLICT")


def test_delivery_history_filters_count_all_failures_and_hide_raw_payloads(world):
    payload = json.dumps({"messages": [
        {"msgtype": "markdown", "markdown": {"content": "### 退款通知\n门店：一店\n" + URL}},
        {"fileId": "private-file-id"}, {"msgtype": "image", "image": {"base64": "private-image"}},
    ], "imageErrors": []})
    for index, (kind, status, bot) in enumerate((
        ("refund", "failed", "first"), ("refund_update", "partial", "first"),
        ("salary_transfer", "sent", "other"), ("review_extras", "cancelled", "first"),
    )):
        world.sql("""INSERT INTO wecom_outbox(id,event_key,kind,status,payload_json,bot_id,next_attempt_at,
                     created_at,sent_at,subject,last_error) VALUES(?,?,?,?,?,?,100,100,?,?,?)""",
                  (str(index), str(index), kind, status, payload, bot, 200 if status == "sent" else None,
                   "internal-subject", URL if status == "failed" else None))
    all_rows = get(world, "records?limit=2&offset=1")
    assert [item["id"] for item in all_rows["items"]] == ["2", "1"]
    assert all_rows["total"] == 4 and all_rows["failureCount"] == 2
    assert datetime.fromisoformat(all_rows["items"][0]["sentAt"]).tzinfo
    filtered = get(world, "records?kind=refund&status=failed&botId=first")
    assert filtered["total"] == 1 and filtered["failureCount"] == get(world)["failureCount"] == 2
    assert "退款通知" in filtered["items"][0]["summary"] and "一店" in filtered["items"][0]["summary"]
    for secret in ("synthetic-wecom-test-key", "private-file-id", "private-image", "internal-subject", "secretRef"):
        assert secret not in json.dumps(filtered)
    assert get(world, "records?kind=refund&botId=other") == {"total": 0, "failureCount": 2, "items": []}
    for query in ("kind=unknown", "status=unknown", "limit=0", "limit=101", "offset=-1"):
        assert_error(world.call("m0", "GET", "/wecom/records?" + query), "VALIDATION_ERROR", 422)
