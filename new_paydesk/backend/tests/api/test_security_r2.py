import hashlib
from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app.core import security
from app.core.config import Settings
from app.core.db import connect_db
from app.main import create_app
from m1_helpers import bootstrap, db_rows, login, setup


def test_lifespan_migrates_nested_path_idempotently(tmp_path):
    path = tmp_path / "new" / "deep" / "app.db"
    application = create_app(Settings(db_path=path))
    assert not path.exists()
    for _ in range(2):
        with TestClient(application):
            assert path.exists()
            with closing(connect_db(path)) as conn:
                assert [row[0] for row in conn.execute(
                    "SELECT version FROM schema_migrations ORDER BY version"
                )] == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
                assert conn.execute("PRAGMA foreign_key_check").fetchall() == []


def test_hashing_uses_random_16_byte_salt_and_legacy_600000_compatibility():
    password = "legacy-password"
    salt = "0123456789abcdef" * 2
    legacy = salt + ":" + hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 600000).hex()
    assert security.verify_password(password, legacy)
    assert not security.verify_password("wrong", legacy)
    encoded = security.hash_password(password)
    algorithm, iterations, salt, digest = encoded.split("$")
    assert algorithm == "pbkdf2_sha256" and int(iterations) >= 600000
    assert len(bytes.fromhex(salt)) == 16 and len(bytes.fromhex(digest)) == 32
    assert security.hash_password(password) != encoded
    assert security.verify_password(password, encoded)
    assert not security.verify_password("wrong", encoded)
    for invalid in ("", "bad:hash", "pbkdf2_sha256$0$00$00", "other$600000$00$00"):
        assert not security.verify_password(password, invalid)


def test_unknown_user_performs_real_dummy_pbkdf2(client, monkeypatch):
    calls = []
    real = hashlib.pbkdf2_hmac
    def traced(*args, **kwargs):
        calls.append(args[3])
        return real(*args, **kwargs)
    monkeypatch.setattr(hashlib, "pbkdf2_hmac", traced)
    assert login(client, "没有用户", "wrong").status_code == 401
    assert calls == [600000]


def test_imported_legacy_hash_logs_in_without_reset(client, manager):
    salt = "23" * 16
    saved = salt + ":" + hashlib.pbkdf2_hmac("sha256", b"OldPass12345", bytes.fromhex(salt), 600000).hex()
    db_rows(client, "UPDATE users SET password_hash=?", (saved,))
    assert login(client, "首位店长", "OldPass12345").status_code == 200


def test_preauth_tampering_expiry_and_missing_cookie(client, monkeypatch):
    bootstrap(client)
    cookie = client.cookies.get("paydesk_preauth")
    body = {"name": "测试员工", "password": "ExamplePass123"}
    for raw in ("", cookie + "x", "bad", "a.b.c"):
        response = client.post("/api/v1/auth/login", json=body, headers={"Cookie": "paydesk_preauth=" + raw})
        assert response.status_code == 403
    monkeypatch.setattr(security, "now_seconds", lambda: 4000000000)
    assert client.post("/api/v1/auth/login", json=body).status_code == 403


def test_login_failure_budget_survives_success_and_app_restart(client, manager):
    for _ in range(4):
        assert login(client, "首位店长", "wrong").status_code == 401
    assert login(client, "首位店长").status_code == 200
    assert login(client, "首位店长", "wrong").status_code == 401
    with TestClient(create_app(client.app.state.settings)) as restarted:
        response = login(restarted, "另个用户", "wrong")
        assert response.status_code == 429


def test_external_ip_spoofing_cannot_rotate_login_budget(tmp_path):
    application = create_app(Settings(db_path=tmp_path / "spoof.db"))
    with TestClient(application, client=("198.51.100.23", 1234)) as browser:
        for i in range(6):
            browser.headers["X-Real-IP"] = f"192.0.2.{i}"
            response = login(browser, "不存在者", "wrong")
            assert response.status_code == (401 if i < 5 else 429)


def test_auth_audit_failure_rolls_back_account_and_session(client, monkeypatch):
    from app.api.v1 import auth
    bootstrap(client)
    def fail(*args, **kwargs):
        raise RuntimeError("audit unavailable")
    monkeypatch.setattr(auth, "record_audit", fail)
    with pytest.raises(RuntimeError, match="audit unavailable"):
        setup(client)
    assert db_rows(client, "SELECT * FROM users") == []
    assert db_rows(client, "SELECT * FROM sessions") == []
