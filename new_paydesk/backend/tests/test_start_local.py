"""Launcher tests use a private directory, synthetic accounts and no network."""
import importlib.util
import os
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings


SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "start_local.py"


@pytest.fixture
def launcher(tmp_path):
    spec = importlib.util.spec_from_file_location("launcher", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.ROOT = tmp_path
    module.LOCAL = tmp_path / ".local/launcher"
    module.DATA = module.LOCAL / "data"
    module.WEB = module.LOCAL / "web"
    module.FRONTEND = tmp_path / "frontend"
    (module.LOCAL / "venv").mkdir(parents=True)
    return module


def test_production_settings_do_not_escape_into_local_data(launcher):
    inherited = {
        "PAYDESK_ENV": "prod", "PAYDESK_DATA_DIR": "external", "PAYDESK_DB_PATH": "external.db",
        "PAYDESK_WECOM_WEBHOOK_URL": "external", "PAYDESK_SETUP_TOKEN": "external",
        "PAYDESK_OFFSITE_DIR": "external", "BACKUP_INTERNAL_TOKEN": "external",
        "VITE_BASE_PATH": "/prod", "UVICORN_HOST": "0.0.0.0",
    }
    with patch.dict(os.environ, inherited):
        launcher.configure_environment()
        assert Settings.from_env() == Settings(data_dir=launcher.DATA)
        assert not launcher.DATA.exists()
        assert os.environ["VITE_BASE_PATH"] == "/" and "UVICORN_HOST" not in os.environ


def test_loopback_only_port_conflicts_and_single_process(launcher):
    with launcher.local_socket(0) as sock:
        host, port = sock.getsockname()
        assert host == "127.0.0.1"
        with pytest.raises(RuntimeError, match=str(port)), launcher.local_socket(port):
            pytest.fail("occupied port")
    with launcher.local_socket(port), launcher.single_instance():
        with pytest.raises(RuntimeError, match="Ctrl"), launcher.single_instance():
            pytest.fail("duplicate startup")
    with launcher.single_instance():
        pass


def test_frontend_serves_routes_and_assets_without_swallowing_api_requests(launcher):
    app = FastAPI()
    app.get("/api/v1/health")(lambda: {"status": "ok"})
    dist = launcher.WEB / "dist"
    dist.mkdir(parents=True)
    (dist / "index.html").write_text("SPA", encoding="utf-8")
    (dist / "app.js").write_text("JS", encoding="utf-8")
    launcher.mount_frontend(app)
    with TestClient(app, base_url="http://127.0.0.1:8765") as client:
        for path in ("/", "/login", "/employee/work", "/employer/reviews"):
            response = client.get(path)
            assert response.text == "SPA" and response.headers["cache-control"] == "no-store"
        assert client.get("/app.js").text == "JS"
        assert client.get("/api/v1/health").json() == {"status": "ok"}
        for path in ("/api/v1/missing", "/missing.js", "/.env"):
            assert client.get(path).status_code == 404
        assert client.get("/", headers={"Host": "example.test"}).status_code == 400


def test_empty_database_uses_existing_prompt_only_once(launcher, monkeypatch):
    from contextlib import closing
    from app.core.db import connect_db
    from app.main import create_app

    app = create_app(Settings(data_dir=launcher.DATA))
    calls = []

    def prompt(command):
        calls.append(command)
        assert command[-3:] == [str(launcher.ROOT / "scripts/create_first_manager.py"),
                                "--db", str(launcher.DATA / "paydesk.sqlite3")]
        with closing(connect_db(command[-1])) as conn:
            conn.execute("INSERT INTO users(id,username,name,password_hash,role,status,created_at) "
                         "VALUES('m','manager','manager','fixture','manager','approved',1)")
        return SimpleNamespace(returncode=0)

    monkeypatch.setattr(launcher.subprocess, "run", prompt)
    launcher.ensure_manager(app)
    launcher.ensure_manager(app)
    assert len(calls) == 1


def test_rebuilds_only_changed_dependencies_and_sources(launcher, monkeypatch):
    source = launcher.FRONTEND
    (source / "src").mkdir(parents=True)
    (launcher.ROOT / "backend").mkdir()
    requirements = launcher.ROOT / "backend/requirements.txt"
    requirements.write_text("fastapi", encoding="utf-8")
    for name in ("package.json", "package-lock.json", ".npmrc", "index.html", "src/main.tsx"):
        (source / name).write_text("original", encoding="utf-8")
    calls = []

    def run(command, **options):
        if "pip" in command:
            calls.append("pip")
        elif "ci" in command:
            calls.append("ci")
            marker = launcher.WEB / "node_modules/vite/package.json"
            marker.parent.mkdir(parents=True, exist_ok=True)
            marker.touch()
        else:
            assert (Path(options["cwd"]) / "src/main.tsx").read_bytes() == (source / "src/main.tsx").read_bytes()
            calls.append("build")
            (launcher.WEB / "dist").mkdir(exist_ok=True)
            (launcher.WEB / "dist/index.html").touch()

    monkeypatch.setattr(launcher.shutil, "which", lambda name: name)
    monkeypatch.setattr(launcher.subprocess, "check_output", lambda *args, **kwargs: "v24.1.0")
    monkeypatch.setattr(launcher.subprocess, "run", run)
    for _ in range(2):
        launcher.prepare_python()
        launcher.prepare_frontend()
    assert calls == ["pip", "ci", "build"]
    (source / "src/main.tsx").write_text("modified", encoding="utf-8")
    launcher.prepare_frontend()
    assert calls[-2:] == ["build", "build"]
    (source / "package-lock.json").write_text("new deps", encoding="utf-8")
    requirements.write_text("fastapi\nuvicorn", encoding="utf-8")
    launcher.prepare_python()
    launcher.prepare_frontend()
    assert calls == ["pip", "ci", "build", "build", "pip", "ci", "build"]
    assert not launcher.DATA.exists()
