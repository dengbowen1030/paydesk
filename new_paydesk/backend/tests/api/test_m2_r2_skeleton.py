"""M2 integration acceptance: seats, quotas, idempotency and write-time identity."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import date, timedelta
import json
from threading import Barrier

import pytest

from m2_helpers import M2World, assert_error, assert_private


@pytest.fixture
def world(client):
    return M2World(client)


def used(world, plan, actor="e0"):
    response = world.call(actor, "GET", "/grab-plans")
    assert response.status_code == 200, response.text
    return next(item for item in response.json()["items"] if item["id"] == plan)


def claimed(world, plan, actor="e0", shops=None):
    response = world.claim(plan, actor, shops)
    assert response.status_code == 200, response.text
    return response.json()["schedule"]


def test_schedule_update_retires_removed_seats_permanently(world):
    plan = world.plan()
    shift = claimed(world, plan, shops=["A", "B"])
    body = {"date": shift["date"], "slot": shift["slot"], "employeeId": "e0", "shopIds": ["A"], "reason": "移除B", "version": 1}
    response = world.call("m0", "PATCH", f"/schedules/{shift['id']}", body)
    assert response.status_code == 200, response.text
    assert_error(world.call("m0", "PATCH", f"/schedules/{shift['id']}", body), "VERSION_CONFLICT")
    restored = world.call("m0", "PATCH", f"/schedules/{shift['id']}", {**body, "version": 2, "shopIds": ["A", "B"]})
    assert restored.status_code == 200, restored.text
    assert world.sql("SELECT shop_id,retired FROM grab_seats ORDER BY shop_id") == [{"shop_id": "A", "retired": 0}, {"shop_id": "B", "retired": 1}]
    assert [cell["used"] for cell in used(world, plan)["cells"]] == [1, 0, 0]


@pytest.mark.parametrize("mutation", ["cancel", "employee", "date", "slot"])
def test_manager_reassignment_permanently_releases_all_seats_and_quota(world, mutation):
    plan = world.plan()
    shift = claimed(world, plan, shops=["A", "B"])
    if mutation == "cancel":
        response = world.call("m0", "POST", f"/schedules/{shift['id']}/cancel", {"version": 1, "reason": "取消"})
    else:
        body = {"date": shift["date"], "slot": shift["slot"], "employeeId": "e0", "shopIds": ["A", "B"], "reason": "调班", "version": 1}
        body[{"employee": "employeeId", "date": "date", "slot": "slot"}[mutation]] = {"employee": "e1", "date": (date.fromisoformat(world.date)+timedelta(days=1)).isoformat(), "slot": "evening"}[mutation]
        response = world.call("m0", "PATCH", f"/schedules/{shift['id']}", body)
    assert response.status_code == 200, response.text
    assert all(row["retired"] == 1 for row in world.sql("SELECT retired FROM grab_seats"))
    assert used(world, plan)["myUsedByRound"] == [0, 0, 0]
    assert all(cell["used"] == 0 for cell in used(world, plan)["cells"])


def test_withdraw_partial_then_all_releases_capacity_and_last_charged_quota(world):
    plan = world.plan()
    shift = claimed(world, plan, shops=["A", "B"])
    first = world.change(shift, shops=["A"])
    assert first.status_code == 201, first.text
    assert first.json()["request"]["source"]["shopIds"] == ["A", "B"]
    assert used(world, plan)["myUsedByRound"] == [1, 0, 0]
    updated = world.call("e0", "GET", f"/schedules?date={world.date}").json()["items"][0]
    last = world.change(updated, shops=["B"])
    assert last.status_code == 201, last.text
    assert last.json()["request"]["status"] == "completed"
    row = world.sql("SELECT status,shop_ids_json FROM schedules WHERE id=?", (shift["id"],))[0]
    assert row["status"] == "cancelled" and json.loads(row["shop_ids_json"]) == ["B"]
    assert used(world, plan)["myUsedByRound"] == [0, 0, 0]
    assert all(row == {"retired": 1, "charge_quota": 0} for row in world.sql("SELECT retired,charge_quota FROM grab_seats"))
    assert claimed(world, plan, "e1", ["A", "B"])["shopIds"] == ["A", "B"]


def test_transfer_accept_preserves_capacity_and_does_not_charge_recipient(world):
    plan = world.plan()
    shift = claimed(world, plan, shops=["A", "B"])
    pending = world.change(shift, "transfer")
    assert pending.status_code == 201, pending.text
    request = pending.json()["request"]
    key = "transfer-accept-intent-01"
    response = world.call("e1", "POST", f"/shift-changes/{request['id']}/accept", {"version": 1, "reason": "接班"}, key)
    assert response.status_code == 200, response.text
    assert response.json()["request"]["status"] == "completed"
    assert world.call("e1", "POST", f"/shift-changes/{request['id']}/accept", {"version": 1, "reason": "接班"}, key).json() == response.json()
    seats = world.sql("SELECT employee_id,charge_quota,retired FROM grab_seats")
    assert seats == [{"employee_id": "e1", "charge_quota": 0, "retired": 0}]*2
    assert used(world, plan)["myUsedByRound"] == used(world, plan, "e1")["myUsedByRound"] == [0, 0, 0]
    assert [cell["used"] for cell in used(world, plan)["cells"]] == [1, 1, 0]
    assert world.sql("SELECT status FROM schedules WHERE id=?", (shift["id"],))[0]["status"] == "cancelled"
    assert_private(response.json())


def test_same_slot_swap_calculates_both_final_shop_sets_atomically(world):
    plan = world.plan()
    source = claimed(world, plan, "e0", ["A"])
    target = claimed(world, plan, "e1", ["B"])
    # A colleague's shift becomes a legal swap target only after its week is
    # published; close the covering grab plan before publishing through the API.
    closed = world.call("m0", "POST", f"/grab-plans/{plan}/close", {"version": 1, "reason": "抢班结束"})
    assert closed.status_code == 200, closed.text
    published = world.call("m0", "POST", "/schedules/week/publish", {"date": world.date})
    assert published.status_code == 200, published.text
    assert published.json()["published"] is True
    pending = world.change(source, "swap", target=target)
    assert pending.status_code == 201, pending.text
    request = pending.json()["request"]
    accepted = world.call("e1", "POST", f"/shift-changes/{request['id']}/accept", {"version": 1, "reason": "交换"})
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["request"]["status"] == "completed"
    assert world.sql("SELECT employee_id,shop_id,charge_quota,retired FROM grab_seats ORDER BY shop_id") == [
        {"employee_id": "e1", "shop_id": "A", "charge_quota": 0, "retired": 0},
        {"employee_id": "e0", "shop_id": "B", "charge_quota": 0, "retired": 0},
    ]
    assert [json.loads(row["shop_ids_json"]) for row in world.sql("SELECT shop_ids_json FROM schedules ORDER BY employee_id")] == [["B"], ["A"]]
    assert [cell["used"] for cell in used(world, plan)["cells"]] == [1, 1, 0]


@pytest.mark.parametrize("stale", ["version", "started", "cancelled", "expired", "employee", "shop"])
def test_accept_stale_request_commits_invalid_and_replays_exactly(world, stale):
    source = world.schedule()
    response = world.change(source, "transfer")
    assert response.status_code == 201, response.text
    request = response.json()["request"]
    updates = {
        "version": ("UPDATE schedules SET version=version+1 WHERE id=?", (source["id"],)),
        "started": ("UPDATE schedules SET work_started=1 WHERE id=?", (source["id"],)),
        "cancelled": ("UPDATE schedules SET status='cancelled' WHERE id=?", (source["id"],)),
        "expired": ("UPDATE schedules SET date='2020-01-01' WHERE id=?", (source["id"],)),
        "employee": ("UPDATE users SET status='disabled' WHERE id='e0'", ()),
        "shop": ("UPDATE shops SET status='inactive' WHERE id='A'", ()),
    }
    world.sql(*updates[stale])
    listed = world.call("e1", "GET", "/shift-changes?status=pending&kind=transfer")
    assert listed.status_code == 200, listed.text
    assert listed.json()["items"][0]["staleReason"]
    key = "stale-accept-intent-01"
    path = f"/shift-changes/{request['id']}/accept"
    accepted = world.call("e1", "POST", path, {"version": 1, "reason": "确认"}, key)
    assert accepted.status_code == 200, accepted.text
    result = accepted.json()["request"]
    assert result["status"] == "invalid" and result["responseReason"] and result["resolvedAt"] and result["version"] == 2
    assert world.sql("SELECT status FROM shift_requests")[0]["status"] == "invalid"
    assert [event["action"] for event in result["events"]][-1] == "invalid"
    assert world.call("e1", "POST", path, {"version": 1, "reason": "确认"}, key).json() == accepted.json()
    assert world.sql("SELECT COUNT(*) AS n FROM schedules WHERE employee_id='e1'")[0]["n"] == 0


@pytest.mark.parametrize("action,actor,terminal", [("cancel", "e0", "cancelled"), ("reject", "e1", "rejected")])
def test_request_terminal_actions_have_permissions_events_and_idempotency(world, action, actor, terminal):
    source = world.schedule()
    request = world.change(source, "transfer").json()["request"]
    path = f"/shift-changes/{request['id']}/{action}"
    body = {"version": 1, "reason": "调整"}
    assert_error(world.call("e2", "POST", path, body), "FORBIDDEN", 403)
    key = "terminal-response-intent-01"
    accepted = world.call(actor, "POST", path, body, key)
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["request"]["status"] == terminal
    assert accepted.json()["request"]["events"][-1]["action"] == action
    assert world.call(actor, "POST", path, body, key).json() == accepted.json()
    assert_error(world.call(actor, "POST", path, body), "SHIFT_CHANGE_CONFLICT")
    assert_error(world.call(actor, "POST", path, {**body, "reason": "改写"}, key), "VERSION_CONFLICT")


def test_creation_replay_and_cross_endpoint_key_reuse(world):
    key = "shared-schedule-intent-01"
    body = {"date": world.date, "slot": "morning", "employeeId": "e0", "shopIds": ["A"], "reason": "排班"}
    first = world.call("m0", "POST", "/schedules", body, key)
    assert first.status_code == 201, first.text
    reverse = dict(reversed(list(body.items())))
    replay = world.call("m0", "POST", "/schedules", reverse, key)
    assert replay.status_code == 201 and replay.json() == first.json()
    assert_error(world.call("m0", "POST", "/schedules", {**body, "employeeId": "e1"}, key), "VERSION_CONFLICT")
    assert_error(world.call("m1", "POST", "/schedules", {**body, "employeeId": "e1"}, key), "SCHEDULE_CONFLICT")
    assert world.call("m1", "POST", "/schedules", {**body, "employeeId": "e1", "shopIds": ["B"]}, key).status_code == 201
    source = first.json()["schedule"]
    original = world.change(source, key="withdraw-intent-key-01")
    assert original.status_code == 201, original.text
    assert world.change(source, key="withdraw-intent-key-01").json() == original.json()
    assert_error(world.call("e0", "POST", f"/shift-changes/{original.json()['request']['id']}/cancel", {"version": 1, "reason": "撤回"}, "withdraw-intent-key-01"), "VERSION_CONFLICT")
    assert world.sql("SELECT COUNT(*) n FROM schedules")[0]["n"] == 2


def test_employee_views_hide_wages_and_grab_assignees_events(world):
    plan = world.plan()
    claimed(world, plan, "e0", ["A"])
    claimed(world, plan, "e1", ["B"])
    for path in (f"/schedules?date={world.date}&employeeId=e1", f"/schedules/week?date={world.date}&employeeId=e1"):
        response = world.call("e0", "GET", path)
        assert response.status_code == 200, response.text
        assert {item["employeeId"] for item in response.json()["items"]} == {"e0"}
        assert_private(response.json())
    overview = world.call("e0", "GET", "/grab-plans")
    assert overview.status_code == 200
    assert_private(overview.json(), {"wageDisplay", "historyWages", "assignees", "events"})
    history = world.call("e0", "GET", f"/schedules/history?date={world.date}")
    assert history.status_code == 200, history.text
    assert_private(history.json())
    assert all(item["after"]["employeeId"] == "e0" for item in history.json()["items"])


def test_fifteen_employees_and_three_manager_readers_race_for_last_seat(world):
    plan = world.plan({"A": 1})
    barrier = Barrier(18)
    def worker(index):
        barrier.wait(timeout=10)
        if index < 15:
            return world.claim(plan, f"e{index}")
        for path in (f"/schedules?date={world.date}", "/grab-plans"):
            response = world.call(f"m{index-15}", "GET", path)
            assert response.status_code == 200, response.text
        return None
    with ThreadPoolExecutor(max_workers=18) as executor:
        results = list(executor.map(worker, range(18)))[:15]
    assert sum(result.status_code == 200 for result in results) == 1
    for response in results:
        if response.status_code != 200:
            assert_error(response, "GRAB_CAPACITY_FULL")
    assert world.sql("SELECT COUNT(*) n FROM grab_seats WHERE retired=0")[0]["n"] == 1
    assert world.sql("SELECT COUNT(*) n FROM schedules WHERE status='active'")[0]["n"] == 1


def test_concurrent_cross_shop_claims_rollback_without_partial_seats(world):
    plan = world.plan({"A": 5, "B": 1})
    barrier = Barrier(15)
    def worker(index):
        barrier.wait(timeout=10)
        return world.claim(plan, f"e{index}", ["A", "B"])
    with ThreadPoolExecutor(max_workers=15) as executor:
        results = list(executor.map(worker, range(15)))
    assert sum(result.status_code == 200 for result in results) == 1
    for response in results:
        if response.status_code != 200:
            assert_error(response, "GRAB_CAPACITY_FULL")
    assert world.sql("SELECT shop_id,COUNT(*) n FROM grab_seats WHERE retired=0 GROUP BY shop_id ORDER BY shop_id") == [{"shop_id": "A", "n": 1}, {"shop_id": "B", "n": 1}]


def test_concurrent_same_key_retries_produce_only_one_effect(world):
    plan = world.plan({"A": 1})
    barrier = Barrier(15)
    def worker(_):
        barrier.wait(timeout=10)
        return world.claim(plan, key="parallel-replay-intent-01")
    with ThreadPoolExecutor(max_workers=15) as executor:
        results = list(executor.map(worker, range(15)))
    assert all(response.status_code == 200 for response in results), [r.text for r in results]
    assert all(response.json() == results[0].json() for response in results)
    for table in ("schedules", "grab_units", "grab_seats", "grab_events", "schedule_history", "idempotency_keys"):
        assert world.sql(f"SELECT COUNT(*) n FROM {table}")[0]["n"] == 1
    assert used(world, plan)["myUsedByRound"] == [1, 0, 0]
    assert_error(world.claim(plan, shops=["B"], key="parallel-replay-intent-01"), "VERSION_CONFLICT")


@pytest.mark.parametrize("module,actor,method,path,body", [
    ("schedules", "m0", "POST", "/schedules", {"date": "2090-01-01", "slot": "morning", "employeeId": "e0", "shopIds": ["A"], "reason": "测试"}),
    ("schedules", "m0", "PATCH", "/schedules/absent", {"version": 1, "date": "2090-01-01", "slot": "morning", "employeeId": "e0", "shopIds": ["A"], "reason": "测试"}),
    ("schedules", "m0", "POST", "/schedules/absent/cancel", {"version": 1, "reason": "测试"}),
    *[("grab_plans", "m0", method, path, {"name": "未来计划", "startDate": "2090-01-01", "endDate": "2090-01-01",
        "rounds": [{"opens": f"2089-12-0{i}T10:00", "closes": f"2089-12-0{i}T11:00", "quota": 1} for i in (1, 2, 3)],
        "cells": [{"date": "2090-01-01", "slot": "morning", "shopId": "A", "capacity": 1}], "reason": "测试", **extra})
      for method, path, extra in (("POST", "/grab-plans", {}), ("PUT", "/grab-plans/absent", {"version": 1}))],
    ("grab_plans", "m0", "POST", "/grab-plans/absent/close", {"version": 1, "reason": "测试"}),
    ("grab_plans", "e0", "POST", "/grab-plans/absent/claims", {"date": "2090-01-01", "slot": "morning", "shopIds": ["A"], "version": 1}),
    ("shift_changes", "e0", "POST", "/shift-changes", {"kind": "withdraw", "sourceId": "absent", "sourceVersion": 1, "shopIds": ["A"], "reason": "测试"}),
    ("shift_changes", "e0", "POST", "/shift-changes/absent/accept", {"version": 1, "reason": "测试"}),
    ("shift_changes", "e0", "POST", "/shift-changes/absent/reject", {"version": 1, "reason": "测试"}),
    ("shift_changes", "e0", "POST", "/shift-changes/absent/cancel", {"version": 1, "reason": "测试"}),
])
@pytest.mark.parametrize("change,error,status", [("role", "FORBIDDEN", 403), ("disabled", "ACCOUNT_NOT_APPROVED", 403), ("revoked", "AUTH_REQUIRED", 401)])
def test_write_revalidates_live_session_before_replay_or_business_checks(world, monkeypatch, module, actor, method, path, body, change, error, status):
    import importlib
    from app.core.locks import write_lock
    route = importlib.import_module("app.api.v1." + module)
    @contextmanager
    def changed_while_waiting():
        if change == "role":
            world.sql("UPDATE users SET role=? WHERE id=?", ("employee" if actor.startswith("m") else "manager", actor))
        elif change == "disabled":
            world.sql("UPDATE users SET status='disabled' WHERE id=?", (actor,))
        else:
            world.sql("DELETE FROM sessions WHERE user_id=?", (actor,))
        with write_lock:
            yield
    monkeypatch.setattr(route, "write_lock", changed_while_waiting())
    response = world.call(actor, method, path, body)
    assert_error(response, error, status)
    for table in ("schedules", "grab_units", "grab_seats", "shift_requests", "idempotency_keys"):
        assert world.sql(f"SELECT COUNT(*) n FROM {table}")[0]["n"] == 0


@pytest.mark.parametrize("action,actor", [("cancel", "e0"), ("accept", "e1"), ("reject", "e1")])
def test_shift_idempotency_records_the_concrete_http_endpoint(world, action, actor):
    source = world.schedule()
    created = world.change(source, "transfer", key="concrete-create-intent-01")
    assert created.status_code == 201, created.text
    request = created.json()["request"]
    path = f"/shift-changes/{request['id']}/{action}"
    response = world.call(actor, "POST", path, {"version": 1, "reason": "处理"}, "concrete-action-intent-01")
    assert response.status_code == 200, response.text
    assert world.sql("SELECT endpoint FROM idempotency_keys WHERE request_id='concrete-create-intent-01'")[0]["endpoint"] == "POST /api/v1/shift-changes"
    assert world.sql("SELECT endpoint FROM idempotency_keys WHERE request_id='concrete-action-intent-01'")[0]["endpoint"] == "POST /api/v1" + path


@pytest.mark.parametrize("operation", ["schedule", "claim", "withdraw", "accept"])
def test_response_persistence_failure_rolls_back_business_history_and_audit(world, monkeypatch, operation):
    import importlib
    if operation == "schedule":
        route = importlib.import_module("app.api.v1.schedules")
        invoke = lambda: world.schedule()
    elif operation == "claim":
        route = importlib.import_module("app.api.v1.grab_plans")
        plan = world.plan()
        invoke = lambda: world.claim(plan)
    else:
        route = importlib.import_module("app.api.v1.shift_changes")
        plan = world.plan()
        source = claimed(world, plan)
        if operation == "withdraw":
            invoke = lambda: world.change(source)
        else:
            pending = world.change(source, "transfer").json()["request"]
            invoke = lambda: world.call("e1", "POST", f"/shift-changes/{pending['id']}/accept", {"version": 1, "reason": "确认"})
    tables = ("schedules", "grab_units", "grab_seats", "grab_events", "schedule_history", "shift_requests", "shift_request_events", "audit_logs", "idempotency_keys")
    before = {table: world.sql(f"SELECT * FROM {table}") for table in tables}
    def storage_unavailable(*args, **kwargs):
        raise RuntimeError("simulated persistence failure")
    monkeypatch.setattr(route, "remember", storage_unavailable)
    with pytest.raises(RuntimeError, match="simulated persistence failure"):
        invoke()
    assert {table: world.sql(f"SELECT * FROM {table}") for table in tables} == before
