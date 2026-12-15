"""Isolated M2 fixtures with real SQLite sessions and HTTP requests."""
from contextlib import closing
from datetime import datetime, timedelta, timezone
import json
import time
from uuid import uuid4

from app.core.db import connect_db
from app.core.locks import write_lock, write_tx
from app.core.security import issue_session

BEIJING = timezone(timedelta(hours=8))


class M2World:
    def __init__(self, client, employees=15):
        self.client = client
        self.path = client.app.state.settings.db_path
        self.date = (datetime.now(BEIJING).date() + timedelta(days=30)).isoformat()
        self.headers = {}
        with closing(connect_db(self.path)) as connection, write_lock, write_tx(connection):
            for user_id, role in [(f"m{i}", "manager") for i in range(3)] + [(f"e{i}", "employee") for i in range(employees)]:
                connection.execute(
                    "INSERT INTO users(id,username,name,password_hash,role,status,created_at) VALUES(?,?,?,?,?,'approved',?)",
                    (user_id, user_id, user_id, "fixture-no-password-login", role, int(time.time())),
                )
                session = issue_session(connection, user_id)
                self.headers[user_id] = {"Cookie": f"paydesk_session={session.token}", "X-CSRF-Token": session.csrf_token}
            for shop in ("A", "B", "C"):
                connection.execute("INSERT INTO shops(id,name,created_at) VALUES(?,?,?)", (shop, f"店{shop}", int(time.time())))

    def sql(self, sql, params=()):
        with closing(connect_db(self.path)) as connection:
            return [dict(row) for row in connection.execute(sql, params)]

    def call(self, actor, method, path, body=None, key=None):
        return self.client.request(method, "/api/v1" + path, json=body,
                                   headers={**self.headers[actor], "X-Request-Id": key or uuid4().hex})

    def schedule(self, actor="e0", shops=None, date=None, slot="morning"):
        response = self.call("m0", "POST", "/schedules", {
            "date": date or self.date, "slot": slot, "employeeId": actor,
            "shopIds": shops or ["A"], "reason": "测试排班",
        })
        assert response.status_code == 201, response.text
        return response.json()["schedule"]

    def legacy_schedule(self, actor, shops=None, date=None, slot="morning"):
        """Seed a pre-single-owner roster for historical permission/attribution tests only."""
        from app.services.schedules import schedule_item
        identifier = "legacy_" + uuid4().hex
        with closing(connect_db(self.path)) as conn, write_lock, write_tx(conn):
            conn.execute("""INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at)
                          VALUES(?,?,?,?,?,unixepoch(),unixepoch())""",
                         (identifier, date or self.date, slot, actor, json.dumps(shops or ["A"])))
            return schedule_item(conn, conn.execute("SELECT * FROM schedules WHERE id=?", (identifier,)).fetchone(), manager=True)

    def plan(self, capacities=None, *, quota=50, date=None):
        date = date or self.date
        plan_id = uuid4().hex
        now = datetime.now(BEIJING).replace(second=0, microsecond=0)
        rounds = []
        for offset in (-1, 1, 3):
            opens, closes = now + timedelta(hours=offset), now + timedelta(hours=offset+1)
            # The first window is two hours wide, keeping the real clock safely inside it.
            if offset == -1:
                closes = now + timedelta(hours=1)
            rounds.append({"opens": opens.strftime("%Y-%m-%dT%H:%M"), "closes": closes.strftime("%Y-%m-%dT%H:%M"),
                           "opensAt": int(opens.timestamp()), "closesAt": int(closes.timestamp()), "quota": quota})
        cells = [{"date": date, "slot": "morning", "shopId": shop, "capacity": capacity}
                 for shop, capacity in (capacities or {"A": 15, "B": 15, "C": 15}).items()]
        self.sql("INSERT INTO grab_plans(id,name,start_date,end_date,rounds_json,cells_json,version,created_at) VALUES(?,?,?,?,?,?,1,?)",
                 (plan_id, "测试计划", date, date, json.dumps(rounds), json.dumps(cells), int(time.time())))
        return plan_id

    def claim(self, plan, actor="e0", shops=None, key=None, date=None):
        return self.call(actor, "POST", f"/grab-plans/{plan}/claims", {
            "version": 1, "date": date or self.date, "slot": "morning", "shopIds": shops or ["A"],
        }, key)

    def change(self, source, kind="withdraw", shops=None, recipient="e1", target=None, target_shops=None, key=None):
        body = {"kind": kind, "sourceId": source["id"], "sourceVersion": source["version"],
                "shopIds": shops or source["shopIds"], "reason": "调整排班"}
        if kind != "withdraw":
            body["recipientId"] = recipient
        if kind == "swap":
            body.update(targetId=target["id"], targetVersion=target["version"], targetShopIds=target_shops or target["shopIds"])
        return self.call(source["employeeId"], "POST", "/shift-changes", body, key)


def assert_error(response, code, status=409):
    assert response.status_code == status, response.text
    assert response.json()["error"]["code"] == code, response.text


def assert_private(value, forbidden=None):
    forbidden = forbidden or {"wageDisplay", "historyWages", "historyDigest", "legacyEmployeeId", "sourceRowCount", "assignees"}
    if isinstance(value, dict):
        assert not set(value) & forbidden
        for item in value.values():
            assert_private(item, forbidden)
    elif isinstance(value, list):
        for item in value:
            assert_private(item, forbidden)
