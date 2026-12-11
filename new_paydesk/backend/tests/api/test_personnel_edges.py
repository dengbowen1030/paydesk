"""Personnel edge cases with real migrated SQLite and opaque sessions."""
from contextlib import closing
import hashlib
import time

from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings
from app.core.db import connect_db
from app.core.locks import write_lock, write_tx
from app.core.migrate import migrate
from app.main import create_app
from m1_helpers import db_rows


@pytest.fixture
def seeded_personnel(tmp_path):
    settings = Settings(db_path=tmp_path / "personnel.sqlite3")
    with closing(connect_db(settings.db_path)) as connection:
        migrate(connection)
        with write_lock, write_tx(connection):
            for identifier, name, role, status in [
                ("manager", "现任店长", "manager", "approved"),
                ("second-manager", "第二店长", "manager", "approved"),
                ("employee", "在职员工", "employee", "approved"),
                ("pending", "待审员工", "employee", "pending"),
                ("disabled", "离职员工", "employee", "disabled"),
            ]:
                connection.execute(
                    "INSERT INTO users (id,username,name,password_hash,role,status,created_at) VALUES (?,?,?,?,?,?,?)",
                    (identifier, name, name, "unusable-test-hash", role, status, int(time.time())),
                )
            connection.execute(
                "INSERT INTO sessions VALUES (?,?,?,?)",
                (hashlib.sha256(b"session-for-manager").hexdigest(), "manager", "csrf-manager", int(time.time()) + 3600),
            )
    with TestClient(create_app(settings)) as client:
        client.cookies.set("paydesk_session", "session-for-manager", path="/api")
        client.headers["X-CSRF-Token"] = "csrf-manager"
        yield client


@pytest.mark.parametrize("method,path,payload,status,field,want", [
    ("get", "/users", None, 200, None, None),
    ("post", "/users", {"name": "新建员工", "role": "employee", "initialPassword": "ExamplePass123"}, 201, "status", "approved"),
    ("post", "/users/pending/approve", {"version": 1}, 200, "status", "approved"),
    ("post", "/users/pending/reject", {"version": 1}, 200, "status", "rejected"),
    ("post", "/users/employee/disable", {"version": 1}, 200, "status", "disabled"),
    ("post", "/users/disabled/enable", {"version": 1}, 200, "status", "approved"),
    ("patch", "/users/employee/role", {"version": 1, "role": "manager"}, 200, "role", "manager"),
    ("patch", "/users/employee/rate", {"version": 1, "rateBp": 0}, 200, "rateBp", 0),
    ("post", "/users/employee/reset-password", None, 200, None, None),
])
def test_personnel_routes_perform_real_mutations(seeded_personnel, method, path, payload, status, field, want):
    response = seeded_personnel.request(method, "/api/v1" + path, json=payload)
    assert response.status_code == status, response.text
    if field:
        assert response.json()["user"][field] == want
    elif method == "get":
        assert len(response.json()["items"]) == 5
    else:
        assert len(response.json()["temporaryPassword"]) >= 12
    if method != "get":
        assert len(db_rows(seeded_personnel, "SELECT * FROM audit_logs")) == 1


@pytest.mark.parametrize("method,path,payload", [
    ("post", "/approve", {"version": 1}),
    ("post", "/reject", {"version": 1}),
    ("post", "/disable", {"version": 1}),
    ("post", "/enable", {"version": 1}),
    ("patch", "/role", {"version": 1, "role": "manager"}),
    ("patch", "/rate", {"version": 1, "rateBp": None}),
    ("post", "/reset-password", None),
])
def test_unknown_personnel_target_returns_not_found(seeded_personnel, method, path, payload):
    response = seeded_personnel.request(method, "/api/v1/users/does-not-exist" + path, json=payload)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"
    assert db_rows(seeded_personnel, "SELECT * FROM audit_logs") == []


def test_failed_audit_rolls_back_mutation_and_revocation(seeded_personnel, monkeypatch):
    from app.api.v1 import users

    before = db_rows(seeded_personnel, "SELECT * FROM users WHERE id='manager'")
    sessions = db_rows(seeded_personnel, "SELECT * FROM sessions")

    def fail_audit(*args, **kwargs):
        raise RuntimeError("audit write failed")

    monkeypatch.setattr(users, "record_audit", fail_audit)
    with pytest.raises(RuntimeError, match="audit write failed"):
        seeded_personnel.patch("/api/v1/users/manager/role", json={"version": 1, "role": "employee"})
    assert db_rows(seeded_personnel, "SELECT * FROM users WHERE id='manager'") == before
    assert db_rows(seeded_personnel, "SELECT * FROM sessions") == sessions


def test_name_query_treats_sql_wildcards_as_literal_characters(seeded_personnel):
    for query in ("%", "_"):
        response = seeded_personnel.get("/api/v1/users", params={"q": query})
        assert response.status_code == 200
        assert response.json()["items"] == []
