"""Transactional audit/idempotency and portable pytest storage regressions."""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
from pathlib import Path
from threading import Barrier
from types import SimpleNamespace

import pytest

from app.core.audit import record_audit
from app.core.db import connect_db
from app.core.errors import AppError
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.migrate import migrate


@pytest.fixture
def infra_db(tmp_path):
    connection = connect_db(tmp_path / "infra.sqlite3")
    migrate(connection)
    with write_lock, write_tx(connection):
        connection.executemany(
            "INSERT INTO users(id,username,name,password_hash,role,status,created_at) "
            "VALUES (?,?,?,'test-hash','employee','approved',1)",
            [("u1", "张三", "张三"), ("u2", "李四", "李四")],
        )
    yield connection
    connection.close()


def test_audit_recursively_redacts_credentials_and_keeps_public_snapshot(infra_db):
    snapshot = {
        "name": "张三", "rate_bp": 7000, "password": "plain-secret",
        "password_hash": "hash-secret", "temporaryPassword": "temporary-secret",
        "setup_token": "setup-secret", "csrf": "csrf-secret", "token": "raw-secret",
        "nested": [{"status": "approved", "csrfToken": "nested-secret", "api_secret": "api-secret"}],
    }
    with write_lock, write_tx(infra_db):
        audit_id = record_audit(
            infra_db, actor_id="u1", action="user.rate", target_type="user",
            target_id="u2", reason="调整提成", before=snapshot, after={"version": 2}, ip="192.0.2.4",
        )
    row = infra_db.execute("SELECT * FROM audit_logs WHERE id=?", (audit_id,)).fetchone()
    assert json.loads(row["before_json"]) == {
        "name": "张三", "rateBp": 7000, "nested": [{"status": "approved"}],
    }
    assert json.loads(row["after_json"]) == {"version": 2}
    assert (row["actor_id"], row["action"], row["target_type"], row["target_id"], row["reason"], row["ip"]) == (
        "u1", "user.rate", "user", "u2", "调整提成", "192.0.2.4",
    )
    assert row["created_at"] > 0
    assert "secret" not in row["before_json"]
    assert snapshot["password"] == "plain-secret"


def test_audit_rejects_autocommit_and_rolls_back_with_business_write(infra_db):
    with pytest.raises(RuntimeError, match="transaction"):
        record_audit(infra_db, actor_id="u1", action="user.rate", target_type="user", target_id="u2")
    with pytest.raises(ValueError, match="rollback"):
        with write_lock, write_tx(infra_db):
            infra_db.execute("UPDATE users SET rate_bp=7000 WHERE id='u2'")
            record_audit(infra_db, actor_id="u1", action="user.rate", target_type="user", target_id="u2")
            raise ValueError("rollback")
    assert infra_db.execute("SELECT rate_bp FROM users WHERE id='u2'").fetchone()[0] is None
    assert infra_db.execute("SELECT COUNT(*) FROM audit_logs").fetchone()[0] == 0


def test_idempotency_replays_original_response_and_separates_users(infra_db):
    key = dict(request_id="intent-1", user_id="u1", endpoint="/grabs", request_hash="hash-1")
    original = StoredResponse(201, {"id": "grab-1", "amountCents": 123, "items": [None, True]})
    with write_lock, write_tx(infra_db):
        assert replay(infra_db, **key) is None
        remember(infra_db, **key, response=original)
    with write_lock, write_tx(infra_db):
        assert replay(infra_db, **key) == original
        remember(infra_db, **key, response=StoredResponse(200, {"shouldNotReplace": True}))
        assert replay(infra_db, **key) == original
        other = {**key, "user_id": "u2"}
        assert replay(infra_db, **other) is None
        remember(infra_db, **other, response=StoredResponse(200, {"id": "grab-2"}))
        assert replay(infra_db, **other) == StoredResponse(200, {"id": "grab-2"})
    assert infra_db.execute("SELECT COUNT(*) FROM idempotency_keys").fetchone()[0] == 2


@pytest.mark.parametrize("changed", [{"endpoint": "/other"}, {"request_hash": "hash-2"}])
def test_idempotency_conflicting_endpoint_or_payload_is_409(infra_db, changed):
    key = dict(request_id="intent-1", user_id="u1", endpoint="/grabs", request_hash="hash-1")
    with write_lock, write_tx(infra_db):
        remember(infra_db, **key, response=StoredResponse(201, {"id": "original"}))
    for operation in [replay, remember]:
        with pytest.raises(AppError) as caught:
            with write_lock, write_tx(infra_db):
                kwargs = {**key, **changed}
                if operation is remember:
                    kwargs["response"] = StoredResponse(201, {"id": "replacement"})
                operation(infra_db, **kwargs)
        assert caught.value.http_status == 409
        assert caught.value.code == "VERSION_CONFLICT"
    assert json.loads(infra_db.execute("SELECT response_json FROM idempotency_keys").fetchone()[0]) == {"id": "original"}


def test_idempotency_requires_transaction_and_rolls_back_result_with_effect(infra_db):
    key = dict(request_id="intent-1", user_id="u1", endpoint="/grabs", request_hash="hash-1")
    for operation in [replay, remember]:
        with pytest.raises(RuntimeError, match="transaction"):
            kwargs = {**key}
            if operation is remember:
                kwargs["response"] = StoredResponse(201, {})
            operation(infra_db, **kwargs)
    with pytest.raises(ValueError, match="rollback"):
        with write_lock, write_tx(infra_db):
            infra_db.execute("UPDATE users SET rate_bp=7000 WHERE id='u1'")
            remember(infra_db, **key, response=StoredResponse(201, {"ok": True}))
            raise ValueError("rollback")
    assert infra_db.execute("SELECT COUNT(*) FROM idempotency_keys").fetchone()[0] == 0
    assert infra_db.execute("SELECT rate_bp FROM users WHERE id='u1'").fetchone()[0] is None


def test_concurrent_duplicate_intent_applies_business_effect_exactly_once(infra_db):
    path = infra_db.execute("PRAGMA database_list").fetchone()[2]
    barrier = Barrier(2)

    def submit():
        connection = connect_db(path)
        key = dict(request_id="same-intent", user_id="u1", endpoint="/grabs", request_hash="payload")
        try:
            barrier.wait(timeout=10)
            with write_lock, write_tx(connection):
                existing = replay(connection, **key)
                if existing is not None:
                    return existing
                connection.execute("UPDATE users SET version=version+1 WHERE id='u1'")
                response = StoredResponse(201, {"version": 2})
                remember(connection, **key, response=response)
                return response
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(lambda _: submit(), range(2)))
    assert results == [StoredResponse(201, {"version": 2}), StoredResponse(201, {"version": 2})]
    assert infra_db.execute("SELECT version FROM users WHERE id='u1'").fetchone()[0] == 2
    assert infra_db.execute("SELECT COUNT(*) FROM idempotency_keys").fetchone()[0] == 1


def load_test_configuration():
    path = Path(__file__).resolve().parents[1] / "conftest.py"
    spec = importlib.util.spec_from_file_location("paydesk_storage_configuration", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def fake_config(basetemp=None):
    return SimpleNamespace(
        option=SimpleNamespace(basetemp=basetemp),
        pluginmanager=SimpleNamespace(hasplugin=lambda name: False),
    )


@pytest.mark.parametrize("error", [PermissionError, OSError])
def test_pytest_basetemp_falls_back_when_backend_cache_cannot_be_created(monkeypatch, tmp_path, error):
    module = load_test_configuration()
    original = Path.mkdir
    cache = tmp_path / ".pytest_cache"
    monkeypatch.setattr(module, "DEFAULT_CACHE_ROOT", cache)

    def denied(path, *args, **kwargs):
        if path == cache or cache in path.parents:
            raise error("foreign ACL")
        return original(path, *args, **kwargs)

    monkeypatch.setattr(Path, "mkdir", denied)
    config = fake_config()
    module.pytest_configure(config)
    result = Path(config.option.basetemp)
    import tempfile
    assert result.parent == Path(tempfile.gettempdir())
    assert result.name.startswith("paydesk-pytest-")


def test_pytest_explicit_basetemp_is_respected_without_probing(monkeypatch):
    module = load_test_configuration()
    monkeypatch.setattr(Path, "mkdir", lambda *args, **kwargs: pytest.fail("explicit path must not be probed"))
    config = fake_config("explicit-user-choice")
    module.pytest_configure(config)
    assert config.option.basetemp == "explicit-user-choice"


def test_pytest_writable_cache_uses_distinct_run_directories(monkeypatch, tmp_path):
    module = load_test_configuration()
    expected_parent = tmp_path / ".pytest_cache"
    monkeypatch.setattr(module, "DEFAULT_CACHE_ROOT", expected_parent)
    first, second = fake_config(), fake_config()
    module.pytest_configure(first)
    module.pytest_configure(second)
    assert Path(first.option.basetemp).parent == expected_parent
    assert Path(second.option.basetemp).parent == expected_parent
    assert first.option.basetemp != second.option.basetemp
    assert not Path(first.option.basetemp).exists()


@pytest.mark.parametrize("failure", ["mkdir", "write_bytes"])
def test_pytest_cache_write_failure_also_moves_enabled_cacheprovider(monkeypatch, tmp_path, failure):
    module = load_test_configuration()
    cache = tmp_path / ".pytest_cache"
    monkeypatch.setattr(module, "DEFAULT_CACHE_ROOT", cache)
    original_write = Path.write_bytes
    original_mkdir = Path.mkdir
    attempted_probes = []

    def denied(path, value):
        if cache in path.parents:
            attempted_probes.append(path.parent)
            raise PermissionError("foreign file ACL")
        return original_write(path, value)

    def denied_mkdir(path, *args, **kwargs):
        if path == cache:
            attempted_probes.append(path)
            raise PermissionError("foreign directory ACL")
        return original_mkdir(path, *args, **kwargs)

    if failure == "mkdir":
        monkeypatch.setattr(Path, "mkdir", denied_mkdir)
    else:
        monkeypatch.setattr(Path, "write_bytes", denied)
    config = fake_config()
    config.pluginmanager.hasplugin = lambda name: name == "cacheprovider"
    config._inicache = {}
    config.cache = SimpleNamespace(_cachedir=cache)
    module.pytest_configure(config)
    import tempfile
    assert Path(config.option.basetemp).parent == Path(tempfile.gettempdir())
    assert config.cache._cachedir == Path(config._inicache["cache_dir"])
    assert config.cache._cachedir.parent == Path(tempfile.gettempdir())
    assert config.cache._cachedir != Path(config.option.basetemp)
    assert attempted_probes and all(not probe.exists() for probe in attempted_probes)
