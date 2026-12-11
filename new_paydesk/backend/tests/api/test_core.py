"""R1 implemented infrastructure tests; business acceptance remains in R2."""
import sqlite3

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError


def test_production_cookie_cannot_be_configured_insecure(monkeypatch):
    from app.core.config import Settings

    monkeypatch.setenv("PAYDESK_ENV", "prod")
    monkeypatch.setenv("PAYDESK_COOKIE_SECURE", "false")
    settings = Settings.from_env()
    assert settings.cookie_secure is True
    assert Settings(env="dev").cookie_secure is False
    with pytest.raises(ValidationError):
        Settings(env="staging")


def test_configuration_reads_paths_and_redacts_secrets(monkeypatch, tmp_path):
    from app.core.config import Settings

    monkeypatch.setenv("PAYDESK_DATA_DIR", str(tmp_path))
    monkeypatch.setenv("PAYDESK_DB_PATH", str(tmp_path / "custom.sqlite3"))
    monkeypatch.setenv("PAYDESK_SETUP_TOKEN", "setup-secret-value")
    monkeypatch.setenv("BACKUP_INTERNAL_TOKEN", "backup-secret-value")
    settings = Settings.from_env()
    assert settings.db_path == tmp_path / "custom.sqlite3"
    assert settings.data_dir == tmp_path
    assert settings.setup_token.get_secret_value() == "setup-secret-value"
    assert "setup-secret-value" not in repr(settings)
    assert "backup-secret-value" not in repr(settings)


def test_connections_enable_all_four_pragmas(tmp_path):
    from app.core.db import connect_db

    db = connect_db(tmp_path / "pragmas.sqlite3")
    try:
        assert db.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
        assert db.execute("PRAGMA synchronous").fetchone()[0] == 1
        assert db.execute("PRAGMA foreign_keys").fetchone()[0] == 1
        assert db.execute("PRAGMA busy_timeout").fetchone()[0] == 15000
    finally:
        db.close()


def test_write_transaction_commits_and_rolls_back_on_failure(tmp_path):
    from app.core.db import connect_db
    from app.core.locks import write_tx

    db = connect_db(tmp_path / "transactions.sqlite3")
    try:
        db.execute("CREATE TABLE entries (id INTEGER PRIMARY KEY)")
        with write_tx(db):
            db.execute("INSERT INTO entries VALUES (1)")
        with pytest.raises(RuntimeError, match="rollback"):
            with write_tx(db):
                db.execute("INSERT INTO entries VALUES (2)")
                raise RuntimeError("rollback")
        assert [row[0] for row in db.execute("SELECT id FROM entries")] == [1]
        assert not db.in_transaction
    finally:
        db.close()


def test_write_transaction_takes_sqlite_write_reservation(tmp_path):
    from app.core.db import connect_db
    from app.core.locks import write_tx

    first = connect_db(tmp_path / "reservation.sqlite3")
    second = connect_db(tmp_path / "reservation.sqlite3")
    try:
        second.execute("PRAGMA busy_timeout = 0")
        with write_tx(first):
            with pytest.raises(sqlite3.OperationalError, match="locked"):
                second.execute("BEGIN IMMEDIATE")
    finally:
        first.close()
        second.close()


def test_nested_transaction_is_rejected_without_committing_outer_work(tmp_path):
    from app.core.db import connect_db
    from app.core.locks import write_tx

    db = connect_db(tmp_path / "nested.sqlite3")
    try:
        db.execute("CREATE TABLE entries (id INTEGER PRIMARY KEY)")
        with write_tx(db):
            db.execute("INSERT INTO entries VALUES (1)")
            with pytest.raises(RuntimeError, match="active transaction"):
                with write_tx(db):
                    pass
            assert db.in_transaction
        assert db.execute("SELECT COUNT(*) FROM entries").fetchone()[0] == 1
    finally:
        db.close()


def test_health_and_not_found_use_public_contract(tmp_path):
    from app.core.config import Settings
    from app.main import create_app

    with TestClient(create_app(Settings(data_dir=tmp_path))) as client:
        response = client.get("/api/v1/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}
        response = client.get("/api/v1/missing")
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "NOT_FOUND"
        assert set(response.json()["error"]) == {"code", "message", "details"}
    assert (tmp_path / "paydesk.sqlite3").exists()


def test_validation_error_does_not_echo_password_or_body(tmp_path):
    from app.main import create_app
    from app.core.config import Settings
    from m1_helpers import bootstrap

    with TestClient(create_app(Settings(data_dir=tmp_path))) as client:
        bootstrap(client)
        response = client.post("/api/v1/auth/register", json={
            "name": "张 三", "password": "never-echo-this-secret",
            "passwordConfirm": "a-different-secret",
        })
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert "never-echo-this-secret" not in response.text
    assert "a-different-secret" not in response.text


def test_rate_limited_response_includes_retry_after(tmp_path):
    from app.core.errors import AppError
    from app.main import create_app
    from app.core.config import Settings

    app = create_app(Settings(data_dir=tmp_path))

    @app.get("/test-limit", include_in_schema=False)
    def limit():
        raise AppError("RATE_LIMITED", 429, "请求过于频繁", {"retryAfter": 42})

    with TestClient(app) as client:
        response = client.get("/test-limit")
    assert response.status_code == 429
    assert response.headers["Retry-After"] == "42"
    assert response.json()["error"]["code"] == "RATE_LIMITED"
