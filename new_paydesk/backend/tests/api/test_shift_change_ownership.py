"""Single-shop ownership and published-week inbox behavior during employee moves."""
import json

import pytest

from m2_helpers import M2World, assert_error


def publish(world):
    response = world.call("m0", "POST", "/schedules/week/publish", {"date": world.date})
    assert response.status_code == 200 and response.json()["published"], response.text


def accept(world, request_id):
    result = world.call("e1", "POST", f"/shift-changes/{request_id}/accept",
                        {"version": 1, "reason": "确认调班"}, "accept-owner-change-001")
    assert result.status_code == 200, result.text
    return result.json()["request"]


@pytest.mark.parametrize("kind,published", [
    ("withdraw", False), ("withdraw", True), ("transfer", False), ("transfer", True), ("swap", True),
])
def test_move_notices_are_scoped_to_published_shop_deltas_and_not_replayed(client, kind, published):
    world = M2World(client, employees=3)
    source = world.schedule("e0", ["A", "B"])
    target = world.schedule("e1", ["C"])
    if published:
        publish(world)
    created = world.change(source, kind, shops=["A"], target=target)
    assert created.status_code == 201, created.text
    request = created.json()["request"]
    expected = {("e0", "A", "removed")}
    if kind != "withdraw":
        assert request["status"] == "pending"
        assert world.sql("SELECT * FROM schedule_notifications") == []
        accepted = accept(world, request["id"])
        assert accepted["status"] == "completed"
        assert accept(world, request["id"]) == accepted
        expected.add(("e1", "A", "assigned"))
    if kind == "swap":
        expected |= {("e1", "C", "removed"), ("e0", "C", "assigned")}
    if not published:
        expected.clear()
    notices = world.sql("SELECT * FROM schedule_notifications")
    assert len(notices) == len(expected)
    assert {(row["employee_id"], row["shop_id"], row["kind"]) for row in notices} == expected
    assert all(row["date"] == world.date and row["slot"] == "morning" for row in notices)
    assignments = world.sql("SELECT employee_id,shop_ids_json FROM schedules WHERE status='active' ORDER BY employee_id")
    assert [sorted(json.loads(row["shop_ids_json"])) for row in assignments] == {
        "withdraw": [["B"], ["C"]],
        "transfer": [["B"], ["A", "C"]],
        "swap": [["B", "C"], ["A"]],
    }[kind]


@pytest.mark.parametrize("side", ["source", "target"])
@pytest.mark.parametrize("when", ["before_create", "before_accept"])
def test_unresolved_legacy_collision_cannot_move_to_a_new_owner(client, side, when):
    world = M2World(client, employees=3)
    source = world.schedule("e0", ["A"])
    target = world.schedule("e1", ["B"])
    publish(world)
    kind = "swap" if side == "target" else "transfer"
    collision = ["B"] if side == "target" else ["A"]
    if when == "before_create":
        world.legacy_schedule("e2", collision)
    created = world.change(source, kind, target=target)
    if when == "before_create":
        assert_error(created, "SCHEDULE_CONFLICT")
        assert world.sql("SELECT * FROM shift_requests") == []
    else:
        assert created.status_code == 201, created.text
        world.legacy_schedule("e2", collision)
        request = accept(world, created.json()["request"]["id"])
        assert request["status"] == "invalid"
        assert request["events"][-1]["action"] == "invalid"
    assert world.sql("SELECT * FROM schedule_notifications") == []
    assert len(world.sql("SELECT * FROM schedule_history")) == 2
    assert world.sql("SELECT employee_id, version, status FROM schedules ORDER BY employee_id") == [
        {"employee_id": employee, "version": 1, "status": "active"} for employee in ("e0", "e1", "e2")
    ]


def test_merge_cannot_exceed_schedule_shop_limit(client):
    world = M2World(client, employees=2)
    source = world.schedule("e0", ["A"])
    world.sql("""WITH RECURSIVE ids(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM ids WHERE i < 100)
                 INSERT INTO shops(id,name,created_at) SELECT 'store'||i, '门店'||i, unixepoch() FROM ids""")
    world.schedule("e1", [f"store{i}" for i in range(1, 101)])
    assert_error(world.change(source, "transfer"), "SCHEDULE_CONFLICT")
    assert world.sql("SELECT * FROM shift_requests") == []
