"""Manager cell edits and employee inboxes share one SQLite transaction."""
from uuid import uuid4

import pytest

from m2_helpers import M2World, assert_error


CELL = "/schedules/cell"
INBOX = "/schedules/notifications"


@pytest.fixture
def world(client):
    return M2World(client, employees=4)


def payload(w, employee, previous=None, shop="A"):
    body = {"date": w.date, "slot": "morning", "shopId": shop, "employeeId": employee}
    if previous:
        body.update(previousId=previous["id"], previousVersion=previous["version"], reason="调整单店负责人")
    return body


def publish(w):
    response = w.call("m0", "POST", "/schedules/week/publish", {"date": w.date})
    assert response.status_code == 200 and response.json()["published"], response.text


def active(w):
    response = w.call("m0", "GET", "/schedules?date=" + w.date)
    assert response.status_code == 200, response.text
    return {item["employeeId"]: item for item in response.json()["items"]}


def inbox(w, actor):
    response = w.call(actor, "GET", INBOX)
    assert response.status_code == 200, response.text
    return response.json()


def test_private_add_replace_and_cancel_do_not_generate_notifications(world):
    w = world
    for employee, before in [("e0", None), ("e1", "e0"), (None, "e1")]:
        previous = active(w)[before] if before else None
        result = w.call("m0", "POST", CELL, payload(w, employee, previous))
        assert result.status_code == 200, result.text
        assert result.json() == {"published": False, "notified": 0}
        assert set(active(w)) == ({employee} if employee else set())
    publish(w)
    assert not w.sql("SELECT * FROM schedule_notifications")
    assert inbox(w, "e0") == inbox(w, "e1") == {"unread": 0, "items": []}


def test_cross_shop_transfer_merges_existing_shift_and_replays_once(world):
    w = world
    original = w.schedule("e0", ["A", "B"])
    target = w.schedule("e1", ["C"])
    publish(w)
    body = payload(w, "e1", original)
    key = uuid4().hex
    result = w.call("m0", "POST", CELL, body, key)
    assert result.status_code == 200, result.text
    assert result.json() == {"published": True, "notified": 2}
    replay = w.call("m0", "POST", CELL, body, key)
    assert replay.status_code == 200 and replay.json() == result.json()
    assert_error(w.call("m0", "POST", CELL, dict(body, employeeId="e2"), key), "VERSION_CONFLICT")
    assert_error(w.call("m1", "POST", CELL, body), "VERSION_CONFLICT")
    roster = active(w)
    assert set(roster) == {"e0", "e1"}
    for employee, row, shops in (("e0", original, ["B"]), ("e1", target, ["C", "A"])):
        item = roster[employee]
        assert item["id"] == row["id"] and item["shopIds"] == shops and item["version"] == row["version"] + 1
    assert len(w.sql("SELECT * FROM schedule_history WHERE action='update'")) == 2
    assert len(w.sql("SELECT * FROM audit_logs WHERE action='schedule.update'")) == 2
    for actor, kind in (("e0", "removed"), ("e1", "assigned")):
        messages = inbox(w, actor)
        assert messages["unread"] == len(messages["items"]) == 1
        notice = messages["items"][0]
        assert notice["kind"] == kind and notice["shopName"] == "店A"
        assert notice["date"] == w.date and notice["slot"] == "morning"
        assert set(notice) == {"id", "date", "slot", "shopName", "kind", "createdAt", "read"}
    assert not inbox(w, "e2")["items"]


def test_legacy_multiple_owners_must_be_removed_individually(world):
    w = world
    first = w.schedule("e0", ["A", "B"])
    other = w.legacy_schedule("e1", ["A", "C"])
    publish(w)
    assert_error(w.call("m0", "POST", CELL, payload(w, "e2", first)), "SCHEDULE_CONFLICT")
    assert_error(w.call("m0", "POST", CELL, payload(w, "e2")), "VERSION_CONFLICT")
    assert not w.sql("SELECT * FROM schedule_notifications")
    result = w.call("m0", "POST", CELL, payload(w, None, other))
    assert result.status_code == 200 and result.json()["notified"] == 1, result.text
    assert active(w)["e1"]["shopIds"] == ["C"]
    assert active(w)["e0"]["shopIds"] == ["A", "B"]
    assert inbox(w, "e1")["items"][0]["kind"] == "removed"
    assert not inbox(w, "e0")["items"]
    assert w.call("m0", "POST", CELL, payload(w, "e2", first)).status_code == 200
    assert active(w)["e0"]["shopIds"] == ["B"]
    assert active(w)["e2"]["shopIds"] == ["A"]


@pytest.mark.parametrize("shops", [["A"], ["A", "B"]])
@pytest.mark.parametrize("failure", ["locked_target", "disabled_target"])
def test_failed_second_write_rolls_back_shift_history_audit_inbox_and_request(world, shops, failure):
    w = world
    source = w.schedule("e0", shops)
    target = w.schedule("e1", ["C"])
    publish(w)
    if failure == "locked_target":
        w.sql("UPDATE schedules SET work_started=1 WHERE id=?", (target["id"],))
    else:
        w.sql("UPDATE users SET status='disabled' WHERE id='e1'")
    tables = ("schedules", "schedule_history", "audit_logs", "schedule_notifications", "idempotency_keys")
    before = {name: w.sql(f"SELECT * FROM {name}") for name in tables}
    request = payload(w, "e1", source)
    key = uuid4().hex
    result = w.call("m0", "POST", CELL, request, key)
    if failure == "locked_target":
        assert_error(result, "SCHEDULE_LOCKED")
    else:
        assert_error(result, "VALIDATION_ERROR", 422)
    for name in tables:
        assert w.sql(f"SELECT * FROM {name}") == before[name], name
    w.sql("UPDATE schedules SET work_started=0 WHERE id=?", (target["id"],))
    w.sql("UPDATE users SET status='approved' WHERE id='e1'")
    retry = w.call("m0", "POST", CELL, request, key)
    assert retry.status_code == 200 and retry.json()["notified"] == 2, retry.text


def test_reject_invalid_stale_locked_or_unauthorized_cell_edits(world):
    w = world
    original = w.schedule()
    publish(w)
    body = payload(w, "e1", original)
    assert_error(w.call("e0", "POST", CELL, body), "FORBIDDEN", 403)
    bad_csrf = {**w.headers["m0"], "X-CSRF-Token": "invalid", "X-Request-Id": uuid4().hex}
    assert_error(w.client.post("/api/v1" + CELL, json=body, headers=bad_csrf), "CSRF_INVALID", 403)
    assert_error(w.call("m0", "POST", CELL, dict(body, previousVersion=None)), "VALIDATION_ERROR", 422)
    assert_error(w.call("m0", "POST", CELL, dict(body, employeeId=None, reason=" ")), "VALIDATION_ERROR", 422)
    assert_error(w.call("m0", "POST", CELL, dict(body, employeeId="e0")), "SCHEDULE_CONFLICT")
    assert_error(w.call("m0", "POST", CELL, dict(body, previousVersion=99)), "VERSION_CONFLICT")
    assert_error(w.call("m0", "POST", CELL, dict(body, shopId="B")), "VERSION_CONFLICT")
    w.sql("UPDATE schedules SET work_started=1 WHERE id=?", (original["id"],))
    assert_error(w.call("m0", "POST", CELL, body), "SCHEDULE_LOCKED")
    assert active(w)["e0"]["version"] == original["version"]
    assert not w.sql("SELECT * FROM schedule_notifications")


def test_notification_read_is_owner_only_and_repeatable(world):
    w = world
    publish(w)
    response = w.call("m0", "POST", CELL, payload(w, "e0"))
    assert response.status_code == 200 and response.json() == {"published": True, "notified": 1}
    assigned = inbox(w, "e0")["items"][0]
    assert not assigned["read"] and assigned["kind"] == "assigned"
    path = f"{INBOX}/{assigned['id']}/read"
    for actor in ("m0", "e1"):
        assert_error(w.call(actor, "POST", path), "NOT_FOUND", 404)
    assert_error(w.client.post("/api/v1" + path, headers={"Cookie": w.headers["e0"]["Cookie"]}), "CSRF_INVALID", 403)
    assert inbox(w, "e0")["unread"] == 1
    for _ in range(2):
        result = w.call("e0", "POST", path)
        assert result.status_code == 200, result.text
        assert result.json() == {"unread": 0, "items": [dict(assigned, read=True)]}
    removed = w.call("m0", "POST", CELL, payload(w, None, active(w)["e0"]))
    assert removed.status_code == 200 and removed.json()["notified"] == 1
    messages = inbox(w, "e0")
    assert messages["unread"] == 1
    assert [(row["kind"], row["read"]) for row in messages["items"]] == [("removed", False), ("assigned", True)]
    assert not active(w)
