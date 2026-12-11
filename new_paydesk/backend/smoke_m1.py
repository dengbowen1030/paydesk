"""Real-process M1 smoke with an isolated disposable SQLite database."""
from contextlib import closing
import http.cookiejar
import json
import os
from pathlib import Path
import secrets
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parent.parent


def main():
    with tempfile.TemporaryDirectory(prefix="paydesk-m1-smoke-") as directory:
        db_path = Path(directory) / "nested" / "smoke.sqlite3"
        environment = {**os.environ, "PAYDESK_ENV": "dev", "PAYDESK_DB_PATH": str(db_path)}
        with (Path(directory) / "uvicorn.log").open("w", encoding="utf-8") as log:
            process = subprocess.Popen([
                sys.executable, "-m", "uvicorn", "app.main:app", "--app-dir", "backend",
                "--host", "127.0.0.1", "--port", "8766", "--no-proxy-headers",
            ], cwd=ROOT, env=environment, stdout=log, stderr=log,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
            try:
                opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
                base = "http://127.0.0.1:8766/api/v1"
                for _ in range(100):
                    if process.poll() is not None:
                        raise RuntimeError("Uvicorn exited before startup")
                    try:
                        with opener.open(base + "/setup/status", timeout=1) as response:
                            bootstrap = json.load(response)
                            csrf = response.headers["X-CSRF-Token"]
                            assert response.status == 200
                        break
                    except (OSError, urllib.error.URLError):
                        time.sleep(0.1)
                else:
                    raise RuntimeError("Uvicorn did not become ready")
                assert bootstrap == {"initialized": False, "setupTokenRequired": False}
                password = secrets.token_urlsafe(24)
                payload = json.dumps({"name": "SmokeManager", "password": password, "passwordConfirm": password}).encode()
                request = urllib.request.Request(base + "/setup/manager", data=payload, headers={
                    "Content-Type": "application/json", "X-CSRF-Token": csrf,
                    "X-Real-IP": "203.0.113.5", "X-Forwarded-For": "198.51.100.8",
                })
                with opener.open(request, timeout=10) as response:
                    created = json.load(response)
                    assert response.status == 201
                with opener.open(base + "/auth/me", timeout=10) as response:
                    current = json.load(response)
                    assert response.status == 200 and current == created
                with closing(sqlite3.connect(db_path)) as connection:
                    assert connection.execute("SELECT ip FROM audit_logs WHERE action='setup.manager'").fetchone()[0] == "203.0.113.5"
                print("setup/status=200 -> setup/manager=201 -> auth/me=200; real TCP proxy IP verified")
            finally:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=10)
    assert not db_path.exists()
    print("Uvicorn stopped; temporary SQLite directory removed")


if __name__ == "__main__":
    main()
