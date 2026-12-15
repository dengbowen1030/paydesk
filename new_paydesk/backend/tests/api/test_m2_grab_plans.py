"""Real HTTP/SQLite behavior for transactional three-round grabbing."""
from contextlib import closing
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor
import json
import threading
import time
from unittest.mock import patch
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.db import connect_db
from m1_helpers import create_user, db_rows, login

TZ = timezone(timedelta(hours=8))


def sql(client, statement, args=()):
    with closing(connect_db(client.app.state.settings.db_path)) as connection:
        return connection.execute(statement, args).fetchall()


def headers():
    return {"X-Request-Id": "req-" + uuid4().hex}


def assert_error(response, code, status=409):
    assert response.status_code == status, response.text
    assert response.json()["error"]["code"] == code


@pytest.fixture
def grab_env(client, manager):
    users = [create_user(client, name=f"抢班员工{i}") for i in range(2)]
    shops = []
    for name in ("抢班甲店", "抢班乙店", "抢班丙店"):
        result = client.post("/api/v1/shops", json={"name": name, "note": "", "version": 0})
        assert result.status_code == 201, result.text
        shops.append(result.json()["shop"]["id"])
    now = int(time.time())
    day = (datetime.now(TZ) + timedelta(days=3)).date().isoformat()
    fmt = lambda value: datetime.fromtimestamp(value, TZ).strftime("%Y-%m-%dT%H:%M")
    rounds = [{"opens": fmt(now + 300 + i * 1200), "closes": fmt(now + 900 + i * 1200), "quota": 1}
              for i in range(3)]
    opens = [int(datetime.fromisoformat(row["opens"]).replace(tzinfo=TZ).timestamp()) for row in rounds]
    cells = [{"date": day, "slot": slot, "shopId": shop, "capacity": 1}
             for slot in ("morning", "afternoon", "evening", "overnight") for shop in shops]
    body = {"name": "三轮验证", "startDate": day, "endDate": day, "rounds": rounds,
            "cells": cells, "reason": "准备排班"}
    sql(client, "INSERT INTO grab_plans VALUES (?,?,?,?,?,?,1,0,?)",
        ("test-plan", body["name"], day, day, json.dumps(rounds), json.dumps(cells), now))
    return {"users": users, "shops": shops, "body": body, "day": day, "opens": opens}


def claim(client, env, *, shops=None, slot="morning", key=None, plan_id="test-plan", version=1):
    body = {"version": version, "date": env["day"], "slot": slot,
            "shopIds": env["shops"][:1] if shops is None else shops}
    return client.post(f"/api/v1/grab-plans/{plan_id}/claims", json=body,
                       headers=headers() if key is None else {"X-Request-Id": key})


def test_overview_uses_precise_clock_and_hard_role_projection(client, grab_env):
    with patch("time.time", return_value=grab_env["opens"][0] + 0.123):
        result = client.get("/api/v1/grab-plans")
    assert result.status_code == 200, result.text
    data = result.json()
    assert data["role"] == "manager"
    assert data["serverNowEpochMs"] == grab_env["opens"][0] * 1000 + 123
    assert data["serverNowIso"].endswith("+08:00")
    assert "events" in data["items"][0]
    assert "assignees" in data["items"][0]["cells"][0]
    login(client, grab_env["users"][0]["name"])
    with patch("time.time", return_value=grab_env["opens"][0]):
        assert claim(client, grab_env).status_code == 200
        data = client.get("/api/v1/grab-plans").json()
    assert data["role"] == "employee"
    assert data["items"][0]["myUsedByRound"] == [1, 0, 0]
    assert data["items"][0]["cells"][0]["mine"] is True
    for key in ("assignees", "events", "employeeName", "wageDisplay", "historyWages"):
        assert key not in json.dumps(data)


def test_create_update_close_plan_versions_overlap_and_replay(client, grab_env):
    sql(client, "DELETE FROM grab_plans")
    body = grab_env["body"]
    key = headers()
    first = client.post("/api/v1/grab-plans", json=body, headers=key)
    assert first.status_code == 201, first.text
    plan = first.json()["plan"]
    repeated = client.post("/api/v1/grab-plans", json=body, headers=key)
    assert (repeated.status_code, repeated.json()) == (201, first.json())
    assert_error(client.post("/api/v1/grab-plans", json={**body, "name": "不同内容"}, headers=key), "VERSION_CONFLICT")
    assert_error(client.post("/api/v1/grab-plans", json=body, headers=headers()), "GRAB_PLAN_OVERLAP")
    updated = client.put(f"/api/v1/grab-plans/{plan['id']}", json={**body, "version": 1})
    assert updated.status_code == 200, updated.text
    assert updated.json()["plan"]["version"] == 2
    assert_error(client.put(f"/api/v1/grab-plans/{plan['id']}", json={**body, "version": 1}), "VERSION_CONFLICT")
    with patch("time.time", return_value=grab_env["opens"][0]):
        assert_error(client.put(f"/api/v1/grab-plans/{plan['id']}", json={**body, "version": 2}), "GRAB_PLAN_LOCKED")
    closed = client.post(f"/api/v1/grab-plans/{plan['id']}/close", json={"version": 2, "reason": "关闭"})
    assert closed.status_code == 200, closed.text
    assert closed.json()["plan"]["closed"] is True
    assert_error(client.post(f"/api/v1/grab-plans/{plan['id']}/close", json={"version": 3, "reason": "重关"}), "GRAB_PLAN_LOCKED")
    # Reopening vacancies creates a separate plan without reviving the closed one.
    replacement = client.post("/api/v1/grab-plans", json=body, headers=headers())
    assert replacement.status_code == 201, replacement.text
    assert replacement.json()["plan"]["id"] != plan["id"]
    original = next(item for item in client.get("/api/v1/grab-plans").json()["items"] if item["id"] == plan["id"])
    assert original == closed.json()["plan"]
    assert len(db_rows(client, "SELECT * FROM grab_events")) == 4
    assert [r["action"] for r in db_rows(client, "SELECT action FROM audit_logs WHERE action LIKE 'grab_plan.%' ORDER BY id")] == [
        "grab_plan.create", "grab_plan.update", "grab_plan.close", "grab_plan.create"]


def test_plan_requires_future_first_round_and_active_shops(client, grab_env):
    sql(client, "DELETE FROM grab_plans")
    with patch("time.time", return_value=grab_env["opens"][0]):
        assert_error(client.post("/api/v1/grab-plans", json=grab_env["body"], headers=headers()), "VALIDATION_ERROR", 422)
    sql(client, "UPDATE shops SET status='inactive' WHERE id=?", (grab_env["shops"][0],))
    assert_error(client.post("/api/v1/grab-plans", json=grab_env["body"], headers=headers()), "VALIDATION_ERROR", 422)


def test_claim_round_boundaries_and_quota_allow_cross_round_topups(client, grab_env):
    login(client, grab_env["users"][0]["name"])
    for index, opens in enumerate(grab_env["opens"]):
        with patch("time.time", return_value=opens - 1):
            assert_error(claim(client, grab_env), "GRAB_NOT_OPEN")
        with patch("time.time", return_value=opens):
            success = claim(client, grab_env, slot=("morning", "afternoon", "evening")[index])
            assert success.status_code == 200, success.text
            assert success.json()["roundNumber"] == index + 1
            assert_error(claim(client, grab_env, slot="overnight"), "GRAB_QUOTA_EXCEEDED")
        closes = int(datetime.fromisoformat(grab_env["body"]["rounds"][index]["closes"]).replace(tzinfo=TZ).timestamp())
        with patch("time.time", return_value=closes):
            assert_error(claim(client, grab_env, slot="overnight"), "GRAB_NOT_OPEN")
    with patch("time.time", return_value=grab_env["opens"][2]):
        topup = claim(client, grab_env, shops=grab_env["shops"][1:])
        assert topup.status_code == 200, topup.text
        assert set(topup.json()["schedule"]["shopIds"]) == set(grab_env["shops"])
        assert client.get("/api/v1/grab-plans").json()["items"][0]["myUsedByRound"] == [1, 1, 1]
    assert len(db_rows(client, "SELECT * FROM grab_units")) == 3
    assert len(db_rows(client, "SELECT * FROM schedules")) == 3


@pytest.mark.parametrize("unavailable", ["full", "inactive", "absent"])
def test_multi_shop_claim_rejects_without_partial_effects(client, grab_env, unavailable):
    cells = grab_env["body"]["cells"]
    if unavailable == "full":
        cells[1]["capacity"] = 0
    elif unavailable == "inactive":
        sql(client, "UPDATE shops SET status='inactive' WHERE id=?", (grab_env["shops"][1],))
    else:
        cells.pop(1)
    sql(client, "UPDATE grab_plans SET cells_json=?", (json.dumps(cells),))
    login(client, grab_env["users"][0]["name"])
    with patch("time.time", return_value=grab_env["opens"][0]):
        assert_error(claim(client, grab_env, shops=grab_env["shops"][:2]), "GRAB_CAPACITY_FULL")
    for table in ("schedules", "grab_units", "grab_seats", "grab_events", "schedule_history", "idempotency_keys"):
        assert db_rows(client, f"SELECT COUNT(*) AS n FROM {table}")[0]["n"] == 0


def test_claim_replay_precedes_business_checks_and_scopes_key_to_actor_path_and_body(client, grab_env):
    login(client, grab_env["users"][0]["name"])
    key = "req-grab-replay-0001"
    with patch("time.time", return_value=grab_env["opens"][0]):
        first = claim(client, grab_env, key=key)
        assert first.status_code == 200, first.text
        assert_error(claim(client, grab_env, key=key, shops=grab_env["shops"][1:]), "VERSION_CONFLICT")
        assert_error(claim(client, grab_env, key=key, plan_id="other-plan"), "VERSION_CONFLICT")
    sql(client, "UPDATE grab_plans SET closed=1,version=2")
    retry = claim(client, grab_env, key=key)
    assert (retry.status_code, retry.json()) == (200, first.json())
    sql(client, "UPDATE grab_plans SET closed=0,version=1")
    login(client, grab_env["users"][1]["name"])
    with patch("time.time", return_value=grab_env["opens"][0]):
        assert_error(claim(client, grab_env, key=key), "GRAB_CAPACITY_FULL")
        assert claim(client, grab_env, key=key, shops=grab_env["shops"][1:2]).status_code == 200
    assert len(db_rows(client, "SELECT * FROM grab_units")) == 2
    assert len(db_rows(client, "SELECT * FROM idempotency_keys")) == 2


def test_claim_conflicts_and_merge_manual_schedule_without_charging_manual_shop(client, grab_env):
    employee = grab_env["users"][0]
    now = int(time.time())
    sql(client, "INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
        ("manual-shift", grab_env["day"], "morning", employee["id"], json.dumps(grab_env["shops"][:1]), now, now))
    login(client, employee["name"])
    with patch("time.time", return_value=grab_env["opens"][0]):
        assert_error(claim(client, grab_env, version=2), "VERSION_CONFLICT")
        assert_error(claim(client, grab_env, plan_id="missing"), "NOT_FOUND", 404)
        assert_error(claim(client, grab_env), "SCHEDULE_CONFLICT")
        added = claim(client, grab_env, shops=grab_env["shops"][1:2])
        assert added.status_code == 200, added.text
        assert added.json()["schedule"]["id"] == "manual-shift"
        cells = client.get("/api/v1/grab-plans").json()["items"][0]["cells"][:3]
        assert [cell["used"] for cell in cells] == [0, 1, 0]
        sql(client, "UPDATE schedules SET work_started=1")
        assert_error(claim(client, grab_env, shops=grab_env["shops"][2:]), "SCHEDULE_LOCKED")


def test_live_seats_ignore_retired_cancelled_reassigned_and_removed_shops(client, grab_env):
    login(client, grab_env["users"][0]["name"])
    with patch("time.time", return_value=grab_env["opens"][0]):
        assert claim(client, grab_env, shops=grab_env["shops"]).status_code == 200
        sql(client, "UPDATE grab_seats SET retired=1 WHERE shop_id=?", (grab_env["shops"][0],))
        sql(client, "UPDATE schedules SET shop_ids_json=?", (json.dumps(grab_env["shops"][:2]),))
        plan = client.get("/api/v1/grab-plans").json()["items"][0]
        assert [cell["used"] for cell in plan["cells"][:3]] == [0, 1, 0]
        assert plan["myUsedByRound"] == [1, 0, 0]
        sql(client, "UPDATE schedules SET employee_id=?", (grab_env["users"][1]["id"],))
        plan = client.get("/api/v1/grab-plans").json()["items"][0]
        assert plan["myUsedByRound"] == [0, 0, 0]
        assert [cell["used"] for cell in plan["cells"][:3]] == [0, 0, 0]


def test_concurrent_same_intent_commits_one_claim(client, grab_env):
    login(client, grab_env["users"][0]["name"])
    barrier = threading.Barrier(6)
    def send(_):
        with TestClient(client.app) as peer:
            peer.cookies.update(client.cookies)
            peer.headers["X-CSRF-Token"] = client.headers["X-CSRF-Token"]
            barrier.wait(timeout=10)
            return claim(peer, grab_env, key="req-simultaneous-retry")
    with patch("time.time", return_value=grab_env["opens"][0]), ThreadPoolExecutor(max_workers=6) as pool:
        responses = list(pool.map(send, range(6)))
    assert all(response.status_code == 200 for response in responses), [r.text for r in responses]
    assert all(response.json() == responses[0].json() for response in responses)
    for table in ("schedules", "grab_units", "grab_seats", "grab_events", "schedule_history", "idempotency_keys"):
        assert db_rows(client, f"SELECT COUNT(*) AS n FROM {table}")[0]["n"] == 1


@pytest.mark.parametrize("transfer_first", [False, True], ids=["cross-round-topup", "reused-transferred-unit"])
def test_seat_first_claim_round_is_independent_of_quota_unit_round(client, monkeypatch, transfer_first):
    """Adding/reusing a quota unit must not rewrite earlier assignees' round."""
    from types import SimpleNamespace
    from app.api.v1 import grab_plans as grab_api
    from app.services.grab_plans import minute_epoch
    from m2_helpers import M2World

    world = M2World(client, employees=2)
    plan_id = world.plan({"A": 1, "B": 1}, quota=1)
    first = world.claim(plan_id, shops=["A"])
    assert first.status_code == 200, first.text
    if transfer_first:
        pending = world.change(first.json()["schedule"], "transfer")
        assert pending.status_code == 201, pending.text
        request = pending.json()["request"]
        accepted = world.call("e1", "POST", f"/shift-changes/{request['id']}/accept", {"version": 1, "reason": "接班"})
        assert accepted.status_code == 200, accepted.text
        assert accepted.json()["request"]["status"] == "completed"
    rounds = json.loads(world.sql("SELECT rounds_json FROM grab_plans WHERE id=?", (plan_id,))[0]["rounds_json"])
    monkeypatch.setattr(grab_api, "time", SimpleNamespace(time=lambda: minute_epoch(rounds[1]["opens"])))
    added = world.claim(plan_id, shops=["B"])
    assert added.status_code == 200, added.text
    plan = world.call("m0", "GET", "/grab-plans").json()["items"][0]
    assert [(cell["shopId"], cell["assignees"][0]["roundNumber"]) for cell in plan["cells"]] == [("A", 1), ("B", 2)]
    assert [cell["used"] for cell in plan["cells"]] == [1, 1]
    assert world.call("e0", "GET", "/grab-plans").json()["items"][0]["myUsedByRound"] == ([0, 1, 0] if transfer_first else [1, 0, 0])
    assert world.call("e1", "GET", "/grab-plans").json()["items"][0]["myUsedByRound"] == [0, 0, 0]
    assert world.sql("SELECT COUNT(*) AS n FROM grab_units")[0]["n"] == 1
