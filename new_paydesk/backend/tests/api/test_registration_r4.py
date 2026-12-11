"""Registration budgets and password hashing must not block unrelated writers."""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, Event

import pytest
from fastapi.testclient import TestClient

from app.api.v1 import auth
from app.core import security
from app.core.config import Settings
from app.core.locks import write_lock
from app.main import create_app
from m1_helpers import PASSWORD, bootstrap, db_rows, setup


def registration(name):
    return {"name": name, "password": PASSWORD, "passwordConfirm": PASSWORD}


@pytest.mark.parametrize("initialized", [False, True])
def test_rejected_setup_does_not_run_expensive_password_hashing(tmp_path, monkeypatch, initialized):
    application = create_app(Settings(env="prod", db_path=tmp_path / "setup-precheck.db", setup_token="valid-token"))
    with TestClient(application, base_url="https://testserver") as browser:
        if initialized:
            assert setup(browser, setupToken="valid-token").status_code == 201

        def unexpected_hash(password):
            raise AssertionError("rejected setup must not spend PBKDF2 work")

        monkeypatch.setattr(auth, "hash_password", unexpected_hash)
        response = setup(browser, setupToken="invalid-token")
        assert response.status_code == (409 if initialized else 403)
        assert response.json()["error"]["code"] == ("SETUP_ALREADY_DONE" if initialized else "SETUP_TOKEN_INVALID")


@pytest.mark.parametrize("duplicate", [False, True], ids=["created", "duplicate"])
def test_registration_sixth_attempt_is_limited_and_budget_survives_restart(client, manager, monkeypatch, duplicate):
    clock = [security.now_seconds()]
    monkeypatch.setattr(security, "now_seconds", lambda: clock[0])
    bootstrap(client)
    for index in range(5):
        name = "首位店长" if duplicate else f"注册员工{index}"
        response = client.post("/api/v1/auth/register", json=registration(name))
        assert response.status_code == (409 if duplicate else 201), response.text
    before = db_rows(client, "SELECT * FROM users")
    clock[0] += 17
    with TestClient(create_app(client.app.state.settings)) as restarted:
        bootstrap(restarted)
        response = restarted.post("/api/v1/auth/register", json=registration("第六名员工"))
        assert response.status_code == 429, response.text
        assert response.json()["error"]["code"] == "RATE_LIMITED"
        assert response.headers["Retry-After"] == "283"
        assert response.json()["error"]["details"] == {"retryAfter": 283}
        assert db_rows(restarted, "SELECT * FROM users") == before
        clock[0] += 283
        assert restarted.post("/api/v1/auth/register", json=registration("窗口后员工")).status_code == 201


def test_concurrent_registrations_atomically_allow_only_five_attempts(client, manager):
    bootstrap(client)
    barrier = Barrier(6)

    def submit(index):
        barrier.wait(timeout=10)
        return client.post("/api/v1/auth/register", json=registration(f"并发员工{index}"))

    with ThreadPoolExecutor(max_workers=6) as pool:
        responses = list(pool.map(submit, range(6)))
    assert sorted(response.status_code for response in responses) == [201] * 5 + [429]
    assert len(db_rows(client, "SELECT * FROM users WHERE status='pending'")) == 5
    assert len(db_rows(client, "SELECT * FROM audit_logs WHERE action='auth.register'")) == 5


@pytest.mark.parametrize("peer", ["127.0.0.1", "198.51.100.20"])
def test_registration_ip_budgets_only_accept_trusted_proxy_headers(client, manager, peer):
    with TestClient(client.app, client=(peer, 1234)) as browser:
        bootstrap(browser)
        for index in range(6):
            browser.headers["X-Real-IP"] = "192.0.2.1"
            response = browser.post("/api/v1/auth/register", json=registration(f"同源员工{index}"))
            assert response.status_code == (201 if index < 5 else 429), response.text
        browser.headers["X-Real-IP"] = "192.0.2.2"
        response = browser.post("/api/v1/auth/register", json=registration("另一来源员工"))
        assert response.status_code == (201 if peer == "127.0.0.1" else 429), response.text


@pytest.mark.parametrize("operation", ["setup", "register", "password"])
def test_password_hashing_allows_other_threads_to_acquire_write_lock(client, monkeypatch, operation):
    if operation != "setup":
        assert setup(client).status_code == 201
    if operation in {"setup", "register"}:
        bootstrap(client)
        path = "/setup/manager" if operation == "setup" else "/auth/register"
        body = registration("哈希测试人员")
    else:
        path = "/auth/password"
        body = {"oldPassword": PASSWORD, "newPassword": "NewPassword123", "newPasswordConfirm": "NewPassword123"}

    hashing = Event()
    resume = Event()
    original_hash = auth.hash_password

    def paused_hash(password):
        hashing.set()
        assert resume.wait(timeout=10), "test did not release hashing"
        return original_hash(password)

    monkeypatch.setattr(auth, "hash_password", paused_hash)
    with ThreadPoolExecutor(max_workers=1) as pool:
        pending = pool.submit(client.post, "/api/v1" + path, json=body)
        try:
            assert hashing.wait(timeout=10), "request did not reach password hashing"
            available = write_lock.acquire(timeout=1)
            if available:
                write_lock.release()
        finally:
            resume.set()
        response = pending.result(timeout=10)
    assert response.status_code == (200 if operation == "password" else 201), response.text
    assert available, "PBKDF2 held the global write lock and blocked another writer"
    user = response.json()["user"]
    saved = db_rows(client, "SELECT password_hash FROM users WHERE id=?", (user["id"],))[0]
    assert security.verify_password(body.get("newPassword", PASSWORD), saved["password_hash"])
