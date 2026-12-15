"""Supplemental plans fill vacancies without reopening old plans or rewriting the roster."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
import json
from threading import Barrier
from unittest.mock import patch
from uuid import uuid4

import pytest

from m2_helpers import BEIJING, M2World, assert_error, assert_private


@pytest.fixture
def scenario(client):
    world = M2World(client, employees=4)
    # The existing M2World plan ends in four hours. Keep all rounds inside the test sessions.
    start = datetime.now(BEIJING).replace(microsecond=0, second=0) + timedelta(hours=5)
    times = [(start + timedelta(minutes=n)).strftime("%Y-%m-%dT%H:%M") for n in range(6)]
    body = {
        "name": "补抢", "startDate": world.date, "endDate": world.date, "reason": "仅补空班",
        "rounds": [{"opens": times[i], "closes": times[i + 1], "quota": 1} for i in (0, 2, 4)],
        "cells": [{"date": world.date, "slot": "morning", "shopId": shop, "capacity": 1}
                  for shop in ("A", "B", "C")],
    }
    return world, body, int(start.timestamp())


def publish(world):
    result = world.call("m0", "POST", "/schedules/week/publish", {"date": world.date})
    assert result.status_code == 200 and result.json()["published"], result.text
    return result.json()


def create_plan(world, body):
    result = world.call("m0", "POST", "/grab-plans", body)
    assert result.status_code == 201, result.text
    return result.json()["plan"]


def test_expired_plan_and_manual_assignments_survive_republishing(scenario):
    world, body, opens = scenario
    original = world.plan({"A": 1, "C": 1})
    assert world.claim(original, "e0", ["A"]).status_code == 200
    world.schedule("e1", ["B"])
    previous = world.sql("SELECT * FROM schedules ORDER BY id")
    assert_error(world.call("m0", "POST", "/grab-plans", body), "GRAB_PLAN_OVERLAP")
    rounds = json.loads(world.sql("SELECT rounds_json FROM grab_plans WHERE id=?", (original,))[0]["rounds_json"])
    with patch("time.time", return_value=rounds[1]["closesAt"]):
        # A break between rounds is not the end of the plan.
        assert world.call("e2", "GET", "/grab-plans").json()["items"][0]["currentRound"] is None
        assert_error(world.call("m0", "POST", "/grab-plans", body), "GRAB_PLAN_OVERLAP")
    with patch("time.time", return_value=rounds[-1]["closesAt"]):
        published = publish(world)
        plan = create_plan(world, body)
        assert plan["id"] != original
        assert [c["shopId"] for c in plan["cells"] if c["capacity"]] == ["C"]
        assert_error(world.call("m0", "POST", "/grab-plans", body), "GRAB_PLAN_OVERLAP")

    with patch("time.time", return_value=opens):
        assert_error(world.claim(original, "e2", ["C"]), "GRAB_NOT_OPEN")
        assert_error(world.claim(plan["id"], "e2", ["C", "B"]), "GRAB_CAPACITY_FULL")
        key = uuid4().hex
        result = world.claim(plan["id"], "e2", ["C"], key)
        assert result.status_code == 200, result.text
        assert world.claim(plan["id"], "e2", ["C"], key).json() == result.json()
        views = world.call("e0", "GET", "/grab-plans").json()["items"]
        assert_private(views, {"assignees", "events"})
        quotas = {item["id"]: item["myUsedByRound"] for item in views}
        assert quotas == {original: [1, 0, 0], plan["id"]: [0, 0, 0]}
    assert world.sql("SELECT * FROM schedules WHERE employee_id IN ('e0','e1') ORDER BY id") == previous
    roster = world.call("e1", "GET", f"/schedules/public-week?date={world.date}").json()
    assert roster["published"] and roster["publishedAt"] == published["publishedAt"]
    assert {s["employeeId"]: s["shopIds"] for s in roster["items"]} == {"e0": ["A"], "e1": ["B"], "e2": ["C"]}
    assert world.sql("SELECT employee_id,shop_id,kind FROM schedule_notifications") == [
        {"employee_id": "e2", "shop_id": "C", "kind": "assigned"}]


def test_create_and_edit_filter_exact_cells_and_reject_empty_plans(scenario):
    world, body, opens = scenario
    fixed = world.schedule("e0", ["A", "B"])
    removed = world.schedule("e1", ["C"])
    publish(world)
    assert_error(world.call("m0", "POST", "/grab-plans", body), "GRAB_CAPACITY_FULL")
    assert not world.sql("SELECT id FROM grab_plans")
    cancel = world.call("m0", "POST", f"/schedules/{removed['id']}/cancel", {"version": 1, "reason": "空出门店"})
    assert cancel.status_code == 200, cancel.text
    plan = create_plan(world, body)
    assert [c["shopId"] for c in plan["cells"] if c["capacity"]] == ["C"]
    world.schedule("e2", ["C"])
    path = f"/grab-plans/{plan['id']}"
    assert_error(world.call("m0", "PUT", path, {**body, "version": 1}), "GRAB_CAPACITY_FULL")
    next_day = (datetime.fromisoformat(world.date).date() + timedelta(days=1)).isoformat()
    body["cells"].extend([
        {**body["cells"][0], "slot": "evening"},
        {**body["cells"][0], "date": next_day},
        {**body["cells"][1], "slot": "evening", "capacity": 0},
    ])
    changed = world.call("m0", "PUT", path, {**body, "version": 1, "endDate": next_day})
    assert changed.status_code == 200, changed.text
    assert {(c["date"], c["slot"], c["shopId"]) for c in changed.json()["plan"]["cells"] if c["capacity"]} == {
        (world.date, "evening", "A"), (next_day, "morning", "A")}
    # Vacancies created after publishing must not expand the original selection.
    cancelled = world.call("m0", "POST", f"/schedules/{fixed['id']}/cancel", {"version": 1, "reason": "计划外空缺"})
    assert cancelled.status_code == 200, cancelled.text
    with patch("time.time", return_value=opens):
        claim = {"date": world.date, "slot": "morning", "shopIds": ["A"], "version": 2}
        assert_error(world.call("e3", "POST", path + "/claims", claim), "GRAB_CAPACITY_FULL")


def test_new_assignment_after_publish_and_concurrent_claims_compete_for_vacancies(scenario):
    world, body, opens = scenario
    publish(world)
    plan = create_plan(world, body)
    world.schedule("e0", ["A", "B"])
    gate = Barrier(2)

    def claim_last(actor):
        gate.wait(timeout=10)
        return world.claim(plan["id"], actor, ["C"])

    with patch("time.time", return_value=opens):
        cells = world.call("e1", "GET", "/grab-plans").json()["items"][0]["cells"]
        assert {c["shopId"] for c in cells if c["remaining"]} == {"C"}
        assert_error(world.claim(plan["id"], "e3", ["C", "A"]), "GRAB_CAPACITY_FULL")
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(claim_last, ("e1", "e2")))
    assert sorted(r.status_code for r in results) == [200, 409]
    assert_error(next(r for r in results if r.status_code == 409), "GRAB_CAPACITY_FULL")
    assert world.sql("SELECT shop_id FROM grab_seats WHERE retired=0") == [{"shop_id": "C"}]
    assert len(world.sql("SELECT id FROM schedules WHERE status='active'")) == 2


def test_employee_adding_second_shop_keeps_original_seat_and_quota(scenario):
    world, body, opens = scenario
    first = world.plan({"A": 1, "B": 1})
    shift = world.claim(first, "e0", ["A"]).json()["schedule"]
    closed = world.call("m0", "POST", f"/grab-plans/{first}/close", {"version": 1, "reason": "首轮排班结束"})
    assert closed.status_code == 200, closed.text
    publish(world)
    second = create_plan(world, body)
    with patch("time.time", return_value=opens):
        claimed = world.claim(second["id"], "e0", ["B"])
        assert claimed.status_code == 200, claimed.text
        merged = claimed.json()["schedule"]
        assert merged["id"] == shift["id"] and merged["employeeId"] == "e0"
        assert merged["shopIds"] == ["A", "B"]
        plans = {p["id"]: p for p in world.call("e0", "GET", "/grab-plans").json()["items"]}
        for identifier, shop in ((first, "A"), (second["id"], "B")):
            plan = plans[identifier]
            assert plan["myUsedByRound"] == [1, 0, 0]
            assert [(c["shopId"], c["used"]) for c in plan["cells"] if c["mine"]] == [(shop, 1)]
    assert world.sql("SELECT id FROM schedules") == [{"id": shift["id"]}]
    assert world.sql("SELECT employee_id,shop_id,kind FROM schedule_notifications") == [
        {"employee_id": "e0", "shop_id": "B", "kind": "assigned"}]


def test_legacy_shift_conflict_rolls_back_entire_multi_shop_claim(scenario):
    world, body, opens = scenario
    legacy = world.call("m0", "POST", "/manual-shifts", {
        "employeeId": "e0", "date": world.date, "slot": "morning", "shopId": "B", "reason": "历史补录",
        "rateBp": 7000, "adSpendCents": 0, "formulaExpr": "ROUND(上下班*提成比例-投流费,2)",
        "modules": {"commuteStart": [0], "commuteEnd": [10000], "refund": [], "transfer": [],
                    "commission": [], "deposit": [], "cost": [], "afterSales": []},
    })
    assert legacy.status_code == 201, legacy.text
    publish(world)
    plan = create_plan(world, body)
    with patch("time.time", return_value=opens):
        assert_error(world.claim(plan["id"], "e0", ["A", "B"]), "SCHEDULE_CONFLICT")
    for table in ("schedules", "grab_units", "grab_seats", "schedule_history", "schedule_notifications"):
        assert not world.sql(f"SELECT 1 FROM {table}"), table
    assert not world.sql("SELECT 1 FROM grab_events WHERE action='claim'")


def test_existing_hundred_shop_shift_cannot_add_another_shop(scenario):
    world, body, opens = scenario
    shops = [f"shop-{index}" for index in range(100)]
    world.sql("INSERT INTO shops(id,name,created_at) SELECT value,value,unixepoch() FROM json_each(?)",
              (json.dumps(shops),))
    world.schedule("e0", shops)
    publish(world)
    plan = create_plan(world, body)
    previous = world.sql("SELECT * FROM schedules")
    with patch("time.time", return_value=opens):
        assert_error(world.claim(plan["id"], "e0", ["A"]), "SCHEDULE_CONFLICT")
    assert world.sql("SELECT * FROM schedules") == previous
    assert not world.sql("SELECT 1 FROM grab_units")
    assert not world.sql("SELECT 1 FROM schedule_notifications")
