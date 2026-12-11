"""In-flight writes must honor authorization changes committed by another writer."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import hashlib
from threading import Event
import time

import pytest
from fastapi.testclient import TestClient

from app.api.v1 import auth, settings, shops, users
from app.core.config import Settings
from app.core.db import connect_db
from app.core.locks import write_lock, write_tx
from app.core.migrate import migrate
from app.core.security import hash_password
from app.main import create_app
from m1_helpers import PASSWORD


@pytest.fixture(scope="module")
def actor_password_hash():
    return hash_password(PASSWORD)


@pytest.fixture
def writer_client(tmp_path, actor_password_hash):
    config = Settings(db_path=tmp_path / "writes.sqlite3")
    with closing(connect_db(config.db_path)) as connection:
        migrate(connection)
        with write_lock, write_tx(connection):
            for identifier, role, status in [
                ("actor", "manager", "approved"),
                ("backup", "manager", "approved"),
                ("employee", "employee", "approved"),
                ("pending", "employee", "pending"),
                ("disabled", "employee", "disabled"),
            ]:
                connection.execute(
                    "INSERT INTO users(id,username,name,password_hash,role,status,created_at) VALUES (?,?,?,?,?,?,?)",
                    (identifier, identifier, identifier, actor_password_hash, role, status, int(time.time())),
                )
            connection.execute(
                "INSERT INTO sessions(token_hash,user_id,csrf,expires_at) VALUES (?,?,?,?)",
                (hashlib.sha256(b"writer-session").hexdigest(), "actor", "writer-csrf", int(time.time()) + 3600),
            )
            for identifier, status in [("shop", "active"), ("backup-shop", "active"), ("inactive", "inactive")]:
                connection.execute(
                    "INSERT INTO shops(id,name,note,status,created_at,version) VALUES (?,?,?, ?,?,1)",
                    (identifier, identifier, "", status, int(time.time())),
                )
    with TestClient(create_app(config)) as client:
        client.cookies.set("paydesk_session", "writer-session", path="/api")
        client.headers["X-CSRF-Token"] = "writer-csrf"
        yield client


PAYROLL_BODY = {
    "version": 0, "rateBp": 5000,
    "adCents": {"morning": 0, "afternoon": 0, "evening": 0, "overnight": 0},
}
PASSWORD_BODY = {
    "oldPassword": PASSWORD, "newPassword": "ChangedPass123", "newPasswordConfirm": "ChangedPass123",
}
WRITE_CASES = [
    (users, "post", "/users", {"name": "new-employee", "role": "employee", "initialPassword": PASSWORD}),
    (users, "post", "/users/pending/approve", {"version": 1}),
    (users, "post", "/users/pending/reject", {"version": 1}),
    (users, "post", "/users/employee/disable", {"version": 1}),
    (users, "post", "/users/disabled/enable", {"version": 1}),
    (users, "patch", "/users/employee/role", {"version": 1, "role": "manager"}),
    (users, "patch", "/users/employee/rate", {"version": 1, "rateBp": 6000}),
    (users, "post", "/users/employee/reset-password", None),
    (shops, "post", "/shops", {"version": 0, "name": "new-shop"}),
    (shops, "patch", "/shops/shop", {"version": 1, "name": "changed-shop"}),
    (shops, "post", "/shops/shop/disable", {"version": 1}),
    (shops, "post", "/shops/inactive/enable", {"version": 1}),
    (settings, "put", "/settings/payroll-defaults", PAYROLL_BODY),
    (settings, "put", "/shops/shop/settings", PAYROLL_BODY),
    (auth, "post", "/auth/password", PASSWORD_BODY),
    (auth, "post", "/auth/logout", None),
]


def database_snapshot(connection):
    return {
        table: [tuple(row) for row in connection.execute(f"SELECT * FROM {table} ORDER BY rowid")]
        for table in ("users", "sessions", "shops", "payroll_settings", "shop_settings", "audit_logs", "login_attempts")
    }


def deny_inflight_write(client, monkeypatch, case, change, expected_status, expected_code):
    module, method, path, payload = case
    authenticated, resume = Event(), Event()
    original_require_session = module.require_session

    def pause_authenticated_request(request, **requirements):
        actor = original_require_session(request, **requirements)
        authenticated.set()
        assert resume.wait(10), "coordinating writer never released the in-flight request"
        return actor

    monkeypatch.setattr(module, "require_session", pause_authenticated_request)
    with ThreadPoolExecutor(max_workers=1) as executor:
        pending = executor.submit(client.request, method, "/api/v1" + path, json=payload)
        try:
            assert authenticated.wait(10), "request never reached its initial authorization check"
            with closing(connect_db(client.app.state.settings.db_path)) as connection:
                with write_lock, write_tx(connection):
                    connection.execute(change)
                after_revocation = database_snapshot(connection)
        finally:
            resume.set()
        response = pending.result(timeout=15)
    assert response.status_code == expected_status, response.text
    assert response.json()["error"]["code"] == expected_code
    with closing(connect_db(client.app.state.settings.db_path)) as connection:
        assert database_snapshot(connection) == after_revocation


@pytest.mark.parametrize("case", WRITE_CASES, ids=[case[2] for case in WRITE_CASES])
def test_every_write_rejects_a_session_revoked_after_initial_authentication(writer_client, monkeypatch, case):
    deny_inflight_write(
        writer_client, monkeypatch, case,
        "DELETE FROM sessions WHERE user_id='actor'", 401, "AUTH_REQUIRED",
    )


@pytest.mark.parametrize("case", [WRITE_CASES[index] for index in (5, 9, 12)], ids=["users", "shops", "settings"])
@pytest.mark.parametrize("change,status,code", [
    ("UPDATE sessions SET expires_at=0 WHERE user_id='actor'", 401, "AUTH_REQUIRED"),
    ("UPDATE users SET status='disabled' WHERE id='actor'", 403, "ACCOUNT_NOT_APPROVED"),
    ("UPDATE users SET role='employee' WHERE id='actor'", 403, "FORBIDDEN"),
])
def test_manager_writes_recheck_expiry_status_and_role(writer_client, monkeypatch, case, change, status, code):
    deny_inflight_write(writer_client, monkeypatch, case, change, status, code)


@pytest.mark.parametrize("case,change,status,code", [
    (WRITE_CASES[14], "UPDATE sessions SET expires_at=0 WHERE user_id='actor'", 401, "AUTH_REQUIRED"),
    (WRITE_CASES[14], "UPDATE users SET status='disabled' WHERE id='actor'", 403, "ACCOUNT_NOT_APPROVED"),
    (WRITE_CASES[15], "UPDATE sessions SET expires_at=0 WHERE user_id='actor'", 401, "AUTH_REQUIRED"),
], ids=["password-expired", "password-disabled", "logout-expired"])
def test_auth_writes_recheck_current_session(writer_client, monkeypatch, case, change, status, code):
    deny_inflight_write(writer_client, monkeypatch, case, change, status, code)
