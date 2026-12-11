"""The scheduler CLI succeeds only after the actual service job completes."""
import importlib.util
import io
import json
from pathlib import Path
import urllib.error

import pytest


@pytest.fixture
def trigger(monkeypatch):
    script = Path(__file__).resolve().parents[3] / "scripts" / "trigger_backup.py"
    spec = importlib.util.spec_from_file_location("paydesk_backup_trigger_test", script)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setenv("BACKUP_INTERNAL_TOKEN", "do-not-print-this-token")
    monkeypatch.setattr(module.sys, "argv", [str(script), "--request-id", "stable-scheduled-intent", "--wait-seconds", "5", "--poll-seconds", "1"])
    clock = [0.0]
    monkeypatch.setattr(module.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(module.time, "sleep", lambda delay: clock.__setitem__(0, clock[0] + delay))
    return module, clock


def responses(module, monkeypatch, jobs):
    calls = []
    class Opener:
        def open(self, request, timeout):
            calls.append((request, timeout))
            item = jobs[min(len(calls) - 1, len(jobs) - 1)]
            if isinstance(item, Exception):
                raise item
            return io.BytesIO(json.dumps({"job": item}).encode())
    monkeypatch.setattr(module.urllib.request, "build_opener", lambda *args: Opener())
    return calls


def job(status, remote="not_configured"):
    return {"id": "scheduled-example", "status": status, "offsiteStatus": remote}


@pytest.mark.parametrize("remote", ["not_configured", "succeeded"])
def test_waits_until_completion_reusing_one_intent(trigger, monkeypatch, capsys, remote):
    module, clock = trigger
    calls = responses(module, monkeypatch, [job("queued"), job("running"), job("succeeded", remote)])
    assert module.main() == 0
    assert len(calls) == 3 and clock[0] == 2
    assert {request.get_header("X-request-id") for request, _ in calls} == {"stable-scheduled-intent"}
    assert all(request.method == "POST" for request, _ in calls)
    output = capsys.readouterr()
    assert json.loads(output.out)["job"]["offsiteStatus"] == remote
    assert "do-not-print-this-token" not in output.out + output.err


@pytest.mark.parametrize("terminal", [job("failed"), job("succeeded", "failed")])
def test_reports_local_or_remote_failure_nonzero(trigger, monkeypatch, capsys, terminal):
    module, _ = trigger
    responses(module, monkeypatch, [job("queued"), terminal])
    assert module.main() != 0
    output = capsys.readouterr()
    assert "stable-scheduled-intent" in output.err
    assert json.loads(output.out)["job"] == terminal


def test_timeout_is_bounded_and_preserves_retry_id(trigger, monkeypatch, capsys):
    module, clock = trigger
    calls = responses(module, monkeypatch, [job("running", "running")])
    assert module.main() != 0
    assert clock[0] == 5 and len(calls) == 5
    assert all(0 < timeout <= 5 for _, timeout in calls)
    output = capsys.readouterr()
    assert "超时" in output.err and "stable-scheduled-intent" in output.err


def test_network_failure_preserves_retry_id_without_printing_token(trigger, monkeypatch, capsys):
    module, _ = trigger
    responses(module, monkeypatch, [urllib.error.URLError("network unavailable")])
    assert module.main() != 0
    output = capsys.readouterr()
    assert "stable-scheduled-intent" in output.err
    assert "do-not-print-this-token" not in output.out + output.err
