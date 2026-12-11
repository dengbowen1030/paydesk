"""M1-R2 acceptance: real HTTP, database effects and simultaneous mutations."""
import pytest



def test_get_health_is_public_and_returns_ok(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_get_time_returns_consistent_beijing_iso_epoch_and_timezone(client):
    from datetime import datetime
    response = client.get("/api/v1/time")
    assert response.status_code == 200
    body = response.json()
    assert body["tz"] == "Asia/Shanghai"
    assert body["iso8601"].endswith("+08:00")
    assert round(datetime.fromisoformat(body["iso8601"]).timestamp() * 1000) == body["epochMs"]


def test_get_setup_status_reports_any_existing_user_and_prod_token_requirement(client):
    from m1_helpers import bootstrap, setup
    assert bootstrap(client).json() == {"initialized": False, "setupTokenRequired": False}
    assert setup(client).status_code == 201
    assert bootstrap(client).json()["initialized"] is True


def test_public_write_csrf_bootstrap_uses_setup_status_cookie_and_header(client):
    from m1_helpers import bootstrap, PASSWORD
    payload = {"name": "测试姓名", "password": PASSWORD, "passwordConfirm": PASSWORD}
    bootstrap(client)
    for path in ("/setup/manager", "/auth/register", "/auth/login"):
        body = {k: v for k, v in payload.items() if path != "/auth/login" or k != "passwordConfirm"}
        for token in (None, "wrong"):
            client.headers.pop("X-CSRF-Token", None)
            response = client.post("/api/v1" + path, json=body, headers={} if token is None else {"X-CSRF-Token": token})
            assert response.status_code == 403, response.text
            assert response.json()["error"]["code"] == "CSRF_INVALID"
    response = bootstrap(client)
    assert response.headers["Cache-Control"] == "no-store"
    cookie = response.headers["Set-Cookie"]
    assert all(item in cookie for item in ("paydesk_preauth=", "HttpOnly", "Path=/api", "SameSite=lax"))
    assert client.post("/api/v1/setup/manager", json=payload).status_code == 201
    # A logged-in user may bootstrap again and submit public writes.
    bootstrap(client)
    assert client.post("/api/v1/auth/register", json={**payload, "name": "另位员工"}).status_code == 201


def test_post_setup_manager_creates_approved_manager_and_session(client):
    import hashlib
    from m1_helpers import setup, db_rows
    response = setup(client, name="　ＡＢ　")
    assert response.status_code == 201, response.text
    user = response.json()["user"]
    assert (user["name"], user["role"], user["status"], user["version"]) == ("AB", "manager", "approved", 1)
    row = db_rows(client, "SELECT * FROM users")[0]
    assert row["username"] == row["name"] == "AB"
    session = db_rows(client, "SELECT * FROM sessions")[0]
    raw = client.cookies.get("paydesk_session")
    assert session["token_hash"] == hashlib.sha256(raw.encode()).hexdigest()
    assert raw != session["token_hash"]
    assert session["csrf"] == response.json()["csrfToken"]
    assert db_rows(client, "SELECT action FROM audit_logs")[0]["action"] == "setup.manager"


def test_prod_setup_requires_constant_time_matching_setup_token(tmp_path):
    from fastapi.testclient import TestClient
    from app.main import create_app
    from app.core.config import Settings
    from m1_helpers import setup
    for configured in (None, "", "configured-setup-secret"):
        with TestClient(create_app(Settings(env="prod", db_path=tmp_path / (str(configured) + ".db"), setup_token=configured)), base_url="https://testserver") as browser:
            for supplied in (None, "wrong-secret"):
                result = setup(browser, **({} if supplied is None else {"setupToken": supplied}))
                assert result.status_code == 403
                assert result.json()["error"]["code"] == "SETUP_TOKEN_INVALID"
                assert "configured-setup-secret" not in result.text
            if configured:
                assert setup(browser, setupToken=configured).status_code == 201


def test_dev_setup_allows_omitted_setup_token(client):
    from m1_helpers import setup
    assert setup(client).status_code == 201


def test_concurrent_setup_allows_exactly_one_first_manager(client):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from m1_helpers import bootstrap, PASSWORD, db_rows
    bootstrap(client)
    barrier = Barrier(2)
    def submit(name):
        barrier.wait(timeout=10)
        return client.post("/api/v1/setup/manager", json={"name": name, "password": PASSWORD, "passwordConfirm": PASSWORD})
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(submit, ["店长甲", "店长乙"]))
    assert sorted(r.status_code for r in results) == [201, 409]
    assert next(r for r in results if r.status_code == 409).json()["error"]["code"] == "SETUP_ALREADY_DONE"
    assert len(db_rows(client, "SELECT * FROM users")) == 1


def test_registration_cannot_lock_out_first_manager_setup(tmp_path):
    from fastapi.testclient import TestClient
    from app.core.config import Settings
    from app.main import create_app
    from m1_helpers import bootstrap, db_rows, setup, PASSWORD

    application = create_app(Settings(env="prod", db_path=tmp_path / "setup.db", setup_token="valid-setup-token"))
    with TestClient(application, base_url="https://testserver") as browser:
        bootstrap(browser)
        response = browser.post("/api/v1/auth/register", json={"name": "待审员工", "password": PASSWORD, "passwordConfirm": PASSWORD})
        assert response.status_code == 403
        assert response.json()["error"]["code"] == "FORBIDDEN"
        assert db_rows(browser, "SELECT * FROM users") == []
        assert bootstrap(browser).json()["initialized"] is False
        response = setup(browser, setupToken="valid-setup-token")
        assert response.status_code == 201
        assert response.json()["user"]["role"] == "manager"
        assert response.json()["user"]["status"] == "approved"


def test_post_register_creates_pending_employee_without_role_override(client, manager):
    from m1_helpers import bootstrap, PASSWORD
    bootstrap(client)
    body = {"name": "注册员工", "password": PASSWORD, "passwordConfirm": PASSWORD}
    for key, value in (("role", "manager"), ("status", "approved"), ("email", "x@y.z")):
        assert client.post("/api/v1/auth/register", json={**body, key: value}).status_code == 422
    response = client.post("/api/v1/auth/register", json=body)
    assert response.status_code == 201
    user = response.json()["user"]
    assert set(user) == {"id", "name", "role", "status", "version", "createdAt"}
    assert (user["role"], user["status"]) == ("employee", "pending")


def test_names_normalize_nfkc_trim_and_conflict_after_normalization(client, manager):
    from m1_helpers import bootstrap, PASSWORD, db_rows
    bootstrap(client)
    def register(name):
        return client.post("/api/v1/auth/register", json={"name": name, "password": PASSWORD, "passwordConfirm": PASSWORD})
    assert register("　ＡＢ　").status_code == 201
    response = register("AB")
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "USERNAME_TAKEN"
    assert register("AB2").status_code == 201
    assert all(row["username"] == row["name"] for row in db_rows(client, "SELECT * FROM users"))


def test_names_reject_internal_whitespace_and_out_of_range_lengths(client, manager):
    from m1_helpers import bootstrap, PASSWORD
    bootstrap(client)
    for name in ("单", "长" * 21, "张 三", "张\t三", "张\u2003三", "张\u00a0三"):
        response = client.post("/api/v1/auth/register", json={"name": name, "password": PASSWORD, "passwordConfirm": PASSWORD})
        assert response.status_code == 422
    for name in ("二字", "长" * 20):
        assert client.post("/api/v1/auth/register", json={"name": name, "password": PASSWORD, "passwordConfirm": PASSWORD}).status_code == 201


def test_post_login_sets_cookie_and_returns_user_and_csrf(client, manager):
    from m1_helpers import login
    old_token = client.cookies.get("paydesk_session")
    response = login(client, "首位店长")
    assert response.status_code == 200
    assert response.json()["user"]["id"] == manager["user"]["id"]
    assert client.cookies.get("paydesk_session") != old_token
    assert response.json()["csrfToken"] != manager["csrfToken"]
    assert response.headers["Cache-Control"] == "no-store"


def test_login_unknown_name_and_wrong_password_share_identical_public_failure(client, manager):
    from m1_helpers import login
    unknown = login(client, "不存在者", "wrong")
    wrong = login(client, "首位店长", "wrong")
    assert unknown.status_code == wrong.status_code == 401
    assert unknown.json() == wrong.json() == {"error": {"code": "INVALID_CREDENTIALS", "message": "姓名或密码错误", "details": None}}


def test_login_limits_five_attempts_per_five_minutes_and_supplies_retry_after(client, manager, monkeypatch):
    from app.core import security
    from m1_helpers import login
    clock = [2000000000]
    monkeypatch.setattr(security, "now_seconds", lambda: clock[0])
    for i in range(5):
        assert login(client, "unknown" + str(i), "wrong").status_code == 401
    clock[0] += 17
    response = login(client, "首位店长")
    assert response.status_code == 429
    assert response.headers["Retry-After"] == "283"
    assert response.json()["error"]["details"] == {"retryAfter": 283}
    clock[0] += 283
    assert login(client, "首位店长").status_code == 200


def test_real_ip_is_trusted_only_for_direct_127_0_0_1_peer():
    from starlette.requests import Request
    from app.core.security import client_ip
    for peer, header, expected in [
        ("198.51.100.1", "192.0.2.1", "198.51.100.1"),
        ("127.0.0.1", " 192.0.2.1 ", "192.0.2.1"),
        ("::1", "2001:db8::1", "2001:db8::1"),
        ("127.0.0.1", "bad", "127.0.0.1"),
        ("127.0.0.1", "192.0.2.1,192.0.2.2", "127.0.0.1"),
    ]:
        request = Request({"type": "http", "client": (peer, 1234), "headers": [(b"x-real-ip", header.encode())]})
        assert client_ip(request) == expected


def test_post_logout_revokes_current_session_for_any_account_state(client, manager):
    from m1_helpers import login
    old = client.cookies.get("paydesk_session")
    assert login(client, "首位店长").status_code == 200
    result = client.post("/api/v1/auth/logout")
    assert result.status_code == 200
    assert "Max-Age=0" in result.headers["Set-Cookie"] and "Path=/api" in result.headers["Set-Cookie"]
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/auth/me", headers={"Cookie": "paydesk_session=" + old}).status_code == 200


def test_get_me_returns_user_and_current_csrf_for_any_account_state(client, manager):
    from m1_helpers import db_rows, login
    for state in ("pending", "approved", "rejected", "disabled"):
        db_rows(client, "UPDATE users SET status=?", (state,))
        result = login(client, "首位店长")
        assert result.status_code == 200
        me = client.get("/api/v1/auth/me")
        assert me.status_code == 200 and me.json() == result.json()
    db_rows(client, "UPDATE sessions SET expires_at=0")
    assert client.get("/api/v1/auth/me").status_code == 401
    client.cookies.clear()
    assert client.get("/api/v1/auth/me").status_code == 401


def test_non_approved_sessions_can_only_use_me_and_logout(client, manager):
    from m1_helpers import db_rows, login
    from test_contracts import ROUTE_CASES
    for state in ("pending", "rejected", "disabled"):
        db_rows(client, "UPDATE users SET status=?", (state,))
        assert login(client, "首位店长").status_code == 200
        for method, path, body in ROUTE_CASES:
            if path in ("/time", "/setup/status", "/setup/manager", "/auth/register", "/auth/login", "/auth/logout", "/auth/me"):
                continue
            response = client.request(method, "/api/v1" + path, json=body)
            assert response.status_code == 403, (path, response.text)
            assert response.json()["error"]["code"] == "ACCOUNT_NOT_APPROVED"
        assert client.get("/api/v1/auth/me").status_code == 200
        assert client.post("/api/v1/auth/logout").status_code == 200


def test_post_password_revokes_all_old_sessions_and_issues_new_session(client, manager):
    from m1_helpers import login, PASSWORD, db_rows
    first = client.cookies.get("paydesk_session")
    assert login(client, "首位店长").status_code == 200
    second = client.cookies.get("paydesk_session")
    response = client.post("/api/v1/auth/password", json={"oldPassword": PASSWORD, "newPassword": "NewPassword123", "newPasswordConfirm": "NewPassword123"})
    assert response.status_code == 200, response.text
    assert response.json()["user"]["version"] == 2
    assert response.json()["csrfToken"] != manager["csrfToken"]
    for token in (first, second):
        assert client.get("/api/v1/auth/me", headers={"Cookie": "paydesk_session=" + token}).status_code == 401
    assert client.get("/api/v1/auth/me").status_code == 200
    assert login(client, "首位店长", PASSWORD).status_code == 401
    assert login(client, "首位店长", "NewPassword123").status_code == 200
    assert db_rows(client, "SELECT * FROM audit_logs WHERE action='auth.password'")


def test_password_change_limits_five_attempts_per_five_minutes(client, manager):
    from m1_helpers import db_rows
    body = {"oldPassword": "wrong", "newPassword": "NewPassword123", "newPasswordConfirm": "NewPassword123"}
    original = db_rows(client, "SELECT password_hash FROM users")[0]
    for _ in range(5):
        response = client.post("/api/v1/auth/password", json=body)
        assert response.status_code == 401 and response.json()["error"]["message"] == "姓名或密码错误"
    response = client.post("/api/v1/auth/password", json=body)
    assert response.status_code == 429
    assert int(response.headers["Retry-After"]) == response.json()["error"]["details"]["retryAfter"]
    assert db_rows(client, "SELECT password_hash FROM users")[0] == original


def test_get_users_filters_status_role_and_normalized_name_query(client, manager):
    from m1_helpers import create_user, db_rows, login
    from fastapi.testclient import TestClient

    selected = create_user(client, "Ａ张员工")
    create_user(client, "张其他人")
    create_user(client, "张管理人", role="manager")
    db_rows(client, "UPDATE users SET status='pending' WHERE id=?", (selected["id"],))
    response = client.get("/api/v1/users", params={"status": "pending", "role": "employee", "q": "  Ａ张 "})
    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == [selected["id"]]
    with TestClient(client.app) as device:
        assert login(device, "张其他人").status_code == 200
        assert device.get("/api/v1/users").json()["error"]["code"] == "FORBIDDEN"
        assert login(device, "A张员工").status_code == 200
        assert device.get("/api/v1/users").json()["error"]["code"] == "ACCOUNT_NOT_APPROVED"


def test_post_users_creates_approved_account_and_returns_generated_password_once(client, manager):
    from m1_helpers import db_rows, login
    from fastapi.testclient import TestClient

    for role, name in [("employee", "随机员工"), ("manager", "随机店长")]:
        response = client.post("/api/v1/users", json={"name": name, "role": role})
        assert response.status_code == 201
        value = response.json()
        assert value["user"]["role"] == role
        assert value["user"]["status"] == "approved"
        assert value["user"]["version"] == 1
        secret = value["temporaryPassword"]
        assert len(secret) >= 12
        assert response.headers["Cache-Control"] == "no-store"
        with TestClient(client.app) as device:
            assert login(device, name, secret).status_code == 200
        assert secret not in client.get("/api/v1/users").text
        assert secret not in str(db_rows(client, "SELECT * FROM audit_logs"))
        row = db_rows(client, "SELECT username,name,password_hash FROM users WHERE id=?", (value["user"]["id"],))[0]
        assert row["username"] == row["name"] == name
        assert row["password_hash"] != secret


def test_post_users_accepts_explicit_initial_password_without_echoing_it(client, manager):
    from m1_helpers import db_rows, login
    from fastapi.testclient import TestClient

    secret = "SpecificSecretPassword42"
    response = client.post("/api/v1/users", json={"name": "指定密码", "role": "employee", "initialPassword": secret})
    assert response.status_code == 201
    assert response.json()["temporaryPassword"] is None
    assert secret not in response.text
    with TestClient(client.app) as device:
        assert login(device, "指定密码", secret).status_code == 200
    password_hash = db_rows(client, "SELECT password_hash FROM users WHERE name='指定密码'")[0]["password_hash"]
    for public in (client.get("/api/v1/users").text, str(db_rows(client, "SELECT * FROM audit_logs"))):
        assert secret not in public and password_hash not in public
    duplicate = client.post("/api/v1/users", json={"name": " 指定密码 ", "role": "manager", "initialPassword": secret})
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "USERNAME_TAKEN"
    assert secret not in duplicate.text


def test_post_user_approve_supports_pending_and_rejected_accounts(client, manager):
    from m1_helpers import create_user, db_rows

    for status, name in [("pending", "待审批人"), ("rejected", "被拒绝人")]:
        user = create_user(client, name)
        db_rows(client, "UPDATE users SET status=? WHERE id=?", (status, user["id"]))
        response = client.post(f"/api/v1/users/{user['id']}/approve", json={"version": 1, "reason": "重新审核"})
        assert response.status_code == 200
        assert response.json()["user"]["status"] == "approved"
        assert response.json()["user"]["version"] == 2
        audit = db_rows(client, "SELECT * FROM audit_logs WHERE action='user.approve' AND target_id=?", (user["id"],))[0]
        assert audit["actor_id"] == manager["user"]["id"]
        assert audit["reason"] == "重新审核"


def test_post_user_reject_changes_pending_account_and_records_audit(client, manager):
    from m1_helpers import create_user, db_rows

    user = create_user(client, "拒绝测试")
    db_rows(client, "UPDATE users SET status='pending' WHERE id=?", (user["id"],))
    path = f"/api/v1/users/{user['id']}/reject"
    response = client.post(path, json={"version": 1, "reason": "信息不符"})
    assert response.status_code == 200
    assert response.json()["user"]["status"] == "rejected"
    assert response.json()["user"]["version"] == 2
    assert client.post(path, json={"version": 1}).json()["error"]["code"] == "VERSION_CONFLICT"
    assert client.post(path, json={"version": 2}).status_code == 422
    audit = db_rows(client, "SELECT * FROM audit_logs WHERE action='user.reject' AND target_id=?", (user["id"],))
    assert len(audit) == 1 and audit[0]["reason"] == "信息不符"


def test_post_user_disable_preserves_history_and_revokes_every_session(client, manager):
    from m1_helpers import create_user, db_rows, login
    from fastapi.testclient import TestClient

    user = create_user(client, "停用员工")
    db_rows(client, "INSERT INTO wages VALUES ('historic-wage',?,'2026-11',12345,'{}')", (user["id"],))
    with TestClient(client.app) as first, TestClient(client.app) as second:
        assert login(first, user["name"]).status_code == 200
        assert login(second, user["name"]).status_code == 200
        response = client.post(f"/api/v1/users/{user['id']}/disable", json={"version": 1})
        assert response.status_code == 200
        assert response.json()["user"]["status"] == "disabled"
        assert response.json()["user"]["version"] == 2
        for device in (first, second):
            assert device.get("/api/v1/auth/me").json()["error"]["code"] == "AUTH_REQUIRED"
    assert db_rows(client, "SELECT amount_cents FROM wages WHERE employee_id=?", (user["id"],)) == [{"amount_cents": 12345}]
    assert db_rows(client, "SELECT * FROM sessions WHERE user_id=?", (user["id"],)) == []
    assert len(db_rows(client, "SELECT * FROM audit_logs WHERE action='user.disable' AND target_id=?", (user["id"],))) == 1


def test_post_user_enable_restores_approved_without_resurrecting_sessions(client, manager):
    from m1_helpers import create_user, login
    from fastapi.testclient import TestClient

    user = create_user(client, "启用员工")
    with TestClient(client.app) as device:
        assert login(device, user["name"]).status_code == 200
        path = f"/api/v1/users/{user['id']}"
        assert client.post(path + "/disable", json={"version": 1}).status_code == 200
        response = client.post(path + "/enable", json={"version": 2})
        assert response.status_code == 200
        assert response.json()["user"]["status"] == "approved"
        assert response.json()["user"]["version"] == 3
        assert device.get("/api/v1/auth/me").status_code == 401
        assert login(device, user["name"]).status_code == 200
        assert client.post(path + "/enable", json={"version": 2}).json()["error"]["code"] == "VERSION_CONFLICT"


def test_patch_user_role_supports_only_manager_and_employee(client, manager):
    from m1_helpers import create_user, db_rows

    user = create_user(client, "角色员工")
    path = f"/api/v1/users/{user['id']}/role"
    for invalid in ("boss", "record_admin", "admin"):
        assert client.patch(path, json={"version": 1, "role": invalid}).status_code == 422
    assert client.patch(f"/api/v1/users/{user['id']}/rate", json={"version": 1, "rateBp": 7000}).status_code == 200
    promoted = client.patch(path, json={"version": 2, "role": "manager"})
    assert promoted.status_code == 200
    assert promoted.json()["user"]["role"] == "manager"
    assert promoted.json()["user"]["rateBp"] is None
    demoted = client.patch(path, json={"version": 3, "role": "employee"})
    assert demoted.status_code == 200
    assert demoted.json()["user"]["role"] == "employee"
    assert demoted.json()["user"]["version"] == 4
    assert demoted.json()["user"]["rateBp"] is None
    db_rows(client, "UPDATE users SET status='pending' WHERE id=?", (user["id"],))
    assert client.patch(path, json={"version": 4, "role": "manager"}).status_code == 422


def test_role_change_immediately_revokes_all_user_sessions(client, manager):
    from m1_helpers import create_user, db_rows, login
    from fastapi.testclient import TestClient

    user = create_user(client, "晋升员工")
    with TestClient(client.app) as first, TestClient(client.app) as second:
        assert login(first, user["name"]).status_code == 200
        assert login(second, user["name"]).status_code == 200
        response = client.patch(f"/api/v1/users/{user['id']}/role", json={"version": 1, "role": "manager"})
        assert response.status_code == 200
        for device in (first, second):
            assert device.get("/api/v1/auth/me").status_code == 401
        new_login = login(first, user["name"])
        assert new_login.status_code == 200
        assert new_login.json()["user"]["role"] == "manager"
        assert new_login.json()["user"]["version"] == 2
        assert first.get("/api/v1/users").status_code == 200
    assert len(db_rows(client, "SELECT * FROM audit_logs WHERE action='user.role' AND target_id=?", (user["id"],))) == 1


def test_last_approved_manager_cannot_be_disabled_or_demoted(client, manager):
    from m1_helpers import create_user, db_rows

    for status in ("pending", "rejected", "disabled"):
        other = create_user(client, "无效店长" + status, role="manager")
        db_rows(client, "UPDATE users SET status=? WHERE id=?", (status, other["id"]))
    path = f"/api/v1/users/{manager['user']['id']}"
    for method, suffix, body in [("post", "/disable", {"version": 1}), ("post", "/reject", {"version": 1}), ("patch", "/role", {"version": 1, "role": "employee"})]:
        response = getattr(client, method)(path + suffix, json=body)
        assert response.status_code == 409
        assert response.json()["error"]["code"] == "LAST_MANAGER_PROTECTED"
    assert client.get("/api/v1/auth/me").json()["user"]["version"] == 1


def test_concurrent_managers_cannot_disable_or_demote_each_other_to_zero(client, manager, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from fastapi.testclient import TestClient
    from app.api.v1 import users as personnel
    from m1_helpers import create_user, db_rows, login

    other = create_user(client, "第二店长", role="manager")
    with TestClient(client.app) as second:
        assert login(second, other["name"]).status_code == 200
        authenticated = Barrier(2)
        real_require = personnel.require_session

        def synchronize_authenticated(request, **kwargs):
            actor = real_require(request, **kwargs)
            authenticated.wait(timeout=10)
            return actor

        monkeypatch.setattr(personnel, "require_session", synchronize_authenticated)
        with ThreadPoolExecutor(max_workers=2) as pool:
            first_call = pool.submit(client.post, f"/api/v1/users/{other['id']}/disable", json={"version": 1})
            second_call = pool.submit(second.post, f"/api/v1/users/{manager['user']['id']}/disable", json={"version": 1})
            results = [first_call.result(), second_call.result()]
    # The winning writer revokes the other actor before its transaction begins.
    assert sorted(response.status_code for response in results) == [200, 401]
    assert next(response for response in results if response.status_code == 401).json()["error"]["code"] == "AUTH_REQUIRED"
    assert len(db_rows(client, "SELECT id FROM users WHERE role='manager' AND status='approved'")) == 1


def test_patch_user_rate_accepts_integer_bp_and_null_inheritance(client, manager):
    from m1_helpers import create_user, db_rows

    user = create_user(client, "提成员工")
    db_rows(client, "INSERT INTO wages VALUES ('rate-wage',?,'2026-11',45678,'{\"rateBp\":1234}')", (user["id"],))
    path = f"/api/v1/users/{user['id']}/rate"
    for version, rate in enumerate((0, 10000, None), start=1):
        response = client.patch(path, json={"version": version, "rateBp": rate})
        assert response.status_code == 200
        assert response.json()["user"]["rateBp"] == rate
        assert response.json()["user"]["version"] == version + 1
    for rate in (-1, 10001, 0.5, True, "7000"):
        assert client.patch(path, json={"version": 4, "rateBp": rate}).status_code == 422
    assert client.patch(path, json={"version": 1, "rateBp": 0}).json()["error"]["code"] == "VERSION_CONFLICT"
    assert client.patch(f"/api/v1/users/{manager['user']['id']}/rate", json={"version": 1, "rateBp": 7000}).status_code == 422
    assert db_rows(client, "SELECT amount_cents,details_json FROM wages WHERE employee_id=?", (user["id"],)) == [{"amount_cents": 45678, "details_json": '{"rateBp":1234}'}]


def test_reset_password_returns_random_secret_once_revokes_sessions_and_audits(client, manager):
    from m1_helpers import create_user, db_rows, login
    from fastapi.testclient import TestClient

    for role, name in [("employee", "重置员工"), ("manager", "重置店长")]:
        user = create_user(client, name, role=role)
        with TestClient(client.app) as first, TestClient(client.app) as second:
            assert login(first, name).status_code == 200
            assert login(second, name).status_code == 200
            response = client.post(f"/api/v1/users/{user['id']}/reset-password")
            assert response.status_code == 200
            secret = response.json()["temporaryPassword"]
            assert len(secret) >= 12
            assert response.headers["Cache-Control"] == "no-store"
            for device in (first, second):
                assert device.get("/api/v1/auth/me").status_code == 401
            assert login(first, name).status_code == 401
            assert login(first, name, secret).status_code == 200
        row = db_rows(client, "SELECT password_hash,version FROM users WHERE id=?", (user["id"],))[0]
        assert row["version"] == 2
        audit = db_rows(client, "SELECT * FROM audit_logs WHERE action='user.reset_password' AND target_id=?", (user["id"],))
        assert len(audit) == 1 and audit[0]["actor_id"] == manager["user"]["id"]
        assert secret not in str(audit) and row["password_hash"] not in str(audit)
        assert secret not in client.get("/api/v1/users").text


def test_get_shops_crops_employee_fields_on_server(client, manager):
    from m1_helpers import create_user, login
    result = client.post('/api/v1/shops', json={'name': '一店', 'note': '仅店长可见', 'version': 0})
    assert result.status_code == 201
    shop = result.json()['shop']
    assert set(client.get('/api/v1/shops').json()['items'][0]) == {'id', 'name', 'status', 'note', 'version', 'createdAt'}
    create_user(client, name='裁剪员工')
    assert login(client, '裁剪员工').status_code == 200
    response = client.get('/api/v1/shops')
    assert response.status_code == 200
    assert response.json() == {'items': [{'id': shop['id'], 'name': '一店', 'status': 'active'}]}


def test_post_shops_creates_active_shop_with_version_one(client, manager):
    from m1_helpers import create_user, db_rows, login
    response = client.post('/api/v1/shops', json={'name': '一店', 'version': 0})
    assert response.status_code == 201
    shop = response.json()['shop']
    assert (shop['status'], shop['version'], shop['note']) == ('active', 1, '')
    rows = db_rows(client, 'SELECT * FROM audit_logs WHERE target_id=?', (shop['id'],))
    assert len(rows) == 1 and rows[0]['actor_id'] == manager['user']['id']
    assert rows[0]['action'] == 'shop.create'
    assert client.post('/api/v1/shops', json={'name': '二店', 'version': 1}).status_code == 422
    create_user(client, name='无权员工')
    login(client, '无权员工')
    assert client.post('/api/v1/shops', json={'name': '二店', 'version': 0}).status_code == 403


def test_patch_shop_updates_requested_fields_with_version_check(client, manager):
    from m1_helpers import db_rows
    response = client.post('/api/v1/shops', json={'name': '一店', 'note': '备注', 'version': 0})
    assert response.status_code == 201
    shop = response.json()['shop']
    path = f"/api/v1/shops/{shop['id']}"
    updated = client.patch(path, json={'note': '', 'version': 1, 'reason': '清空备注'})
    assert updated.status_code == 200
    assert (updated.json()['shop']['name'], updated.json()['shop']['note'], updated.json()['shop']['version']) == ('一店', '', 2)
    assert client.patch(path, json={'name': '改名', 'version': 1}).json()['error']['code'] == 'VERSION_CONFLICT'
    assert client.patch(path, json={'status': 'inactive', 'version': 2}).status_code == 422
    assert client.patch('/api/v1/shops/missing', json={'name': '改名', 'version': 1}).status_code == 404
    audit = db_rows(client, "SELECT * FROM audit_logs WHERE target_id=? AND action='shop.update'", (shop['id'],))
    assert len(audit) == 1 and audit[0]['reason'] == '清空备注'


def test_post_shop_disable_preserves_at_least_one_active_shop(client, manager):
    from m1_helpers import db_rows
    response = client.post('/api/v1/shops', json={'name': '一店', 'version': 0})
    assert response.status_code == 201
    shop = response.json()['shop']
    path = f"/api/v1/shops/{shop['id']}/disable"
    denied = client.post(path, json={'version': 1})
    assert denied.status_code == 409 and denied.json()['error']['code'] == 'LAST_ACTIVE_SHOP'
    assert client.post('/api/v1/shops', json={'name': '二店', 'version': 0}).status_code == 201
    disabled = client.post(path, json={'version': 1})
    assert disabled.status_code == 200
    assert disabled.json()['shop']['status'] == 'inactive' and disabled.json()['shop']['version'] == 2
    assert len(db_rows(client, 'SELECT id FROM shops')) == 2
    assert client.post(path, json={'version': 2}).status_code == 422


def test_concurrent_shop_disables_cannot_leave_zero_active_shops(client, manager):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from m1_helpers import db_rows
    shops = []
    for name in ('一店', '二店'):
        response = client.post('/api/v1/shops', json={'name': name, 'version': 0})
        assert response.status_code == 201
        shops.append(response.json()['shop'])
    barrier = Barrier(2)
    def disable(shop):
        barrier.wait(timeout=10)
        return client.post(f"/api/v1/shops/{shop['id']}/disable", json={'version': 1})
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(disable, shops))
    assert sorted(response.status_code for response in responses) == [200, 409]
    assert next(response for response in responses if response.status_code == 409).json()['error']['code'] == 'LAST_ACTIVE_SHOP'
    assert len(db_rows(client, "SELECT id FROM shops WHERE status='active'")) == 1


def test_post_shop_enable_restores_active_with_incremented_version(client, manager):
    from m1_helpers import db_rows
    response = client.post('/api/v1/shops', json={'name': '一店', 'version': 0})
    assert response.status_code == 201
    shop = response.json()['shop']
    assert client.post('/api/v1/shops', json={'name': '二店', 'version': 0}).status_code == 201
    assert client.post(f"/api/v1/shops/{shop['id']}/disable", json={'version': 1}).status_code == 200
    path = f"/api/v1/shops/{shop['id']}/enable"
    assert client.post(path, json={'version': 1}).json()['error']['code'] == 'VERSION_CONFLICT'
    restored = client.post(path, json={'version': 2})
    assert restored.status_code == 200
    assert restored.json()['shop']['status'] == 'active' and restored.json()['shop']['version'] == 3
    assert len(db_rows(client, "SELECT id FROM audit_logs WHERE action='shop.enable'")) == 1
    assert client.post(path, json={'version': 3}).status_code == 422


def test_get_shift_slots_returns_exactly_four_fixed_beijing_slots(client, manager):
    response = client.get('/api/v1/shift-slots')
    assert response.status_code == 200
    assert response.json()['items'] == [
        {'key': 'morning', 'name': '早班', 'start': '06:00', 'end': '13:00', 'crossesMidnight': False},
        {'key': 'afternoon', 'name': '下午班', 'start': '13:00', 'end': '18:00', 'crossesMidnight': False},
        {'key': 'evening', 'name': '晚班', 'start': '18:00', 'end': '23:00', 'crossesMidnight': False},
        {'key': 'overnight', 'name': '凌晨班', 'start': '23:00', 'end': '06:00', 'crossesMidnight': True},
    ]


def test_get_payroll_defaults_distinguishes_unconfigured_null_from_zero(client, manager):
    from m1_helpers import create_user, login
    response = client.get('/api/v1/settings/payroll-defaults')
    assert response.status_code == 200
    assert response.json() == {'rateBp': None, 'adCents': {'morning': None, 'afternoon': None, 'evening': None, 'overnight': None}, 'version': 0, 'updatedBy': None, 'updatedAt': None}
    create_user(client, name='薪酬员工')
    login(client, '薪酬员工')
    assert client.get('/api/v1/settings/payroll-defaults').status_code == 403


def test_put_payroll_defaults_updates_all_integer_values_and_version_atomically(client, manager):
    from m1_helpers import db_rows
    path = '/api/v1/settings/payroll-defaults'
    payload = {'rateBp': 7000, 'adCents': {'morning': 0, 'afternoon': 100, 'evening': 200, 'overnight': 300}, 'version': 0}
    response = client.put(path, json=payload)
    assert response.status_code == 200
    assert response.json()['rateBp'] == 7000 and response.json()['adCents'] == payload['adCents']
    assert response.json()['version'] == 1 and response.json()['updatedBy'] == manager['user']['id']
    assert client.put(path, json=payload).json()['error']['code'] == 'VERSION_CONFLICT'
    for rate in (-1, 1.5, 10001):
        assert client.put(path, json={**payload, 'rateBp': rate, 'version': 1}).status_code == 422
    assert client.put(path, json={**payload, 'adCents': {'morning': 0}, 'version': 1}).status_code == 422
    assert client.put(path, json={**payload, 'adCents': {**payload['adCents'], 'morning': -1}, 'version': 1}).status_code == 422
    assert len(db_rows(client, "SELECT id FROM audit_logs WHERE action='settings.payroll-defaults'")) == 1


def test_get_shop_settings_returns_overrides_and_effective_inheritance(client, manager):
    response = client.post('/api/v1/shops', json={'name': '一店', 'version': 0})
    assert response.status_code == 201
    path = f"/api/v1/shops/{response.json()['shop']['id']}/settings"
    initial = client.get(path)
    assert initial.status_code == 200
    empty = {'rateBp': None, 'adCents': {'morning': None, 'afternoon': None, 'evening': None, 'overnight': None}}
    assert initial.json()['effective'] == empty and initial.json()['version'] == 0
    assert client.get('/api/v1/shops/missing/settings').status_code == 404
    defaults = {'rateBp': 7000, 'adCents': {'morning': 100, 'afternoon': 200, 'evening': 300, 'overnight': 400}, 'version': 0}
    assert client.put('/api/v1/settings/payroll-defaults', json=defaults).status_code == 200
    result = client.put(path, json={'rateBp': 0, 'adCents': {**empty['adCents'], 'afternoon': 0}, 'version': 0})
    assert result.status_code == 200
    assert result.json()['effective'] == {'rateBp': 0, 'adCents': {'morning': 100, 'afternoon': 0, 'evening': 300, 'overnight': 400}}


def test_put_shop_settings_restores_inheritance_with_null_and_keeps_snapshots(client, manager):
    from m1_helpers import db_rows
    response = client.post('/api/v1/shops', json={'name': '一店', 'version': 0})
    assert response.status_code == 201
    path = f"/api/v1/shops/{response.json()['shop']['id']}/settings"
    payload = {'rateBp': 5000, 'adCents': {'morning': 1, 'afternoon': 2, 'evening': 3, 'overnight': 4}, 'version': 0}
    assert client.put(path, json={**payload, 'version': 1}).json()['error']['code'] == 'VERSION_CONFLICT'
    assert client.put(path, json=payload).status_code == 200
    assert client.put(path, json=payload).json()['error']['code'] == 'VERSION_CONFLICT'
    defaults = {'rateBp': 7000, 'adCents': {'morning': 10, 'afternoon': 20, 'evening': 30, 'overnight': 40}, 'version': 0}
    assert client.put('/api/v1/settings/payroll-defaults', json=defaults).status_code == 200
    restored = client.put(path, json={'rateBp': None, 'adCents': {'morning': None, 'afternoon': None, 'evening': 0, 'overnight': None}, 'version': 1})
    assert restored.status_code == 200 and restored.json()['version'] == 2
    assert restored.json()['effective'] == {'rateBp': 7000, 'adCents': {'morning': 10, 'afternoon': 20, 'evening': 0, 'overnight': 40}}
    assert len(db_rows(client, "SELECT id FROM audit_logs WHERE action='settings.shop'")) == 2
    assert client.put('/api/v1/shops/missing/settings', json=payload).status_code == 404


def test_get_audit_logs_filters_actor_action_target_and_paginates_without_duplicates(client, manager):
    for name in ('一店', '二店', '三店'):
        assert client.post('/api/v1/shops', json={'name': name, 'version': 0}).status_code == 201
    params = {'actorId': manager['user']['id'], 'action': 'shop.create', 'targetType': 'shop', 'limit': 1}
    ids = []
    for _ in range(3):
        response = client.get('/api/v1/audit-logs', params=params)
        assert response.status_code == 200
        data = response.json()
        assert len(data['items']) == 1
        item = data['items'][0]
        assert item['action'] == 'shop.create' and item['actorId'] == manager['user']['id'] and item['targetType'] == 'shop'
        ids.append(item['id'])
        if data['nextCursor']:
            params['cursor'] = data['nextCursor']
    assert data['nextCursor'] is None and ids == sorted(set(ids), reverse=True) and len(ids) == 3
    assert client.get('/api/v1/audit-logs', params={'cursor': 'broken'}).status_code == 422
    assert client.get('/api/v1/audit-logs', params={'limit': 101}).status_code == 422
    assert client.get('/api/v1/audit-logs', params={'actorId': 'missing'}).json()['items'] == []


def test_every_write_requires_session_or_preauth_csrf(client, manager):
    from test_contracts import ROUTE_CASES
    from m1_helpers import bootstrap, db_rows
    before = db_rows(client, "SELECT * FROM users")
    audits = db_rows(client, "SELECT * FROM audit_logs")
    bootstrap(client)
    for method, path, body in ROUTE_CASES:
        if method == "GET":
            continue
        for token in (None, "wrong"):
            client.headers.pop("X-CSRF-Token", None)
            response = client.request(method, "/api/v1" + path, json=body,
                                      headers={} if token is None else {"X-CSRF-Token": token})
            assert response.status_code == 403, (path, response.text)
            assert response.json()["error"]["code"] == "CSRF_INVALID"
    assert db_rows(client, "SELECT * FROM users") == before
    assert db_rows(client, "SELECT * FROM audit_logs") == audits


def test_prod_cookies_always_use_secure_httponly_lax_and_api_path(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from app.core.config import Settings
    from app.main import create_app
    from m1_helpers import bootstrap, setup
    monkeypatch.setenv("PAYDESK_COOKIE_SECURE", "false")
    application = create_app(Settings(env="prod", db_path=tmp_path / "secure.db", setup_token="setup-secret"))
    with TestClient(application, base_url="https://testserver") as browser:
        preauth = bootstrap(browser)
        created = setup(browser, setupToken="setup-secret")
        assert created.status_code == 201
        assert browser.get("/api/v1/auth/me").status_code == 200
        logout = browser.post("/api/v1/auth/logout")
        assert logout.status_code == 200
        for response in (preauth, created, logout):
            cookie = response.headers["Set-Cookie"]
            assert all(part in cookie for part in ("Secure", "HttpOnly", "SameSite=lax", "Path=/api"))
            assert "Domain=" not in cookie
        assert "Max-Age=0" in logout.headers["Set-Cookie"]


def test_validation_errors_share_error_envelope_without_secret_input(client, manager):
    from m1_helpers import bootstrap
    session_csrf = manager["csrfToken"]
    bootstrap(client)
    responses = [client.post("/api/v1/auth/register", json={
        "name": "张 三", "password": "never-echo-this-secret", "passwordConfirm": "different-secret",
    })]
    client.headers["X-CSRF-Token"] = session_csrf
    responses.extend([
        client.patch("/api/v1/users/" + "x" * 129 + "/rate", json={"rateBp": 1, "version": 1}),
        client.get("/api/v1/audit-logs", params={"limit": 101}),
    ])
    for response in responses:
        assert response.status_code == 422
        assert set(response.json()) == {"error"}
        assert set(response.json()["error"]) == {"code", "message", "details"}
        assert response.json()["error"]["code"] == "VALIDATION_ERROR"
        assert "never-echo-this-secret" not in response.text and "different-secret" not in response.text
