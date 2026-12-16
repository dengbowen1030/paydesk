"""R1 boundaries that remain useful after services replace the placeholders."""
from contextlib import closing
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.core.db import connect_db
from app.main import create_app
from app.schemas.finance import CreateDailyLedgerRequest
from app.schemas.legacy_import import CreateLegacyShiftRequest
from m2_helpers import M2World, assert_error


@pytest.mark.parametrize("method,path", [
    ("GET", "/daily-ledgers?dateFrom=2026-01-01&dateTo=2026-01-31"),
    ("GET", "/expenses"), ("GET", "/profit-reports?year=2026"),
    ("GET", "/imports"), ("GET", "/manual-shifts"), ("GET", "/backups"),
    ("POST", "/diagnostics"), ("POST", "/imports/x/original"),
    ("POST", "/backups/x/download"),
])
def test_m5_sensitive_routes_reject_employee(client, method, path):
    world = M2World(client, employees=1)
    assert_error(world.call("e0", method, path), "FORBIDDEN", 403)


@pytest.mark.parametrize("path", ["/imports/x/original", "/backups/x/download", "/diagnostics"])
def test_sensitive_exports_and_read_only_diagnostics_require_csrf(client, path):
    world = M2World(client, employees=0)
    response = client.post("/api/v1" + path, headers={"Cookie": world.headers["m0"]["Cookie"]})
    assert_error(response, "CSRF_INVALID", 403)


@pytest.mark.parametrize("amount", [1.25, "100", True, 9007199254740992])
def test_finance_input_rejects_non_exact_or_unsafe_cents(amount):
    with pytest.raises(ValidationError):
        CreateDailyLedgerRequest.model_validate({
            "shopId": "A", "date": "2026-01-01", "revenueCents": amount,
            "transferCents": 0, "refundCents": 0, "costCents": 0,
            "adSpendCents": 0, "shareCents": 0, "reason": "录入流水",
        })


def test_manual_entry_does_not_require_an_import_batch():
    body = CreateLegacyShiftRequest.model_validate({
        "shopId": "A", "employeeId": "e0", "date": "2026-01-01", "slot": "morning",
        "modules": {"commuteStart": [], "commuteEnd": [], "refund": [], "transfer": [],
                    "commission": [], "deposit": [], "cost": [], "afterSales": []},
        "rateBp": 7000, "adSpendCents": 0, "formulaExpr": "上下班", "reason": "补录",
    })
    assert body.import_id is None
    assert body.modules.commute_start == []


def test_internal_backup_ignores_spoofed_forwarding_headers(tmp_path):
    app = create_app(Settings(data_dir=tmp_path, backup_internal_token="test-backup-token"))
    with TestClient(app, client=("198.51.100.1", 50000)) as client:
        response = client.post("/api/v1/internal/backups", headers={
            "X-Backup-Token": "test-backup-token", "X-Request-Id": uuid4().hex,
            "X-Forwarded-For": "127.0.0.1", "X-Real-IP": "127.0.0.1",
        })
        assert_error(response, "FORBIDDEN", 403)


def test_m5_migration_keeps_foreign_keys_and_source_uniqueness(client):
    with closing(connect_db(client.app.state.settings.db_path)) as conn:
        assert conn.execute("SELECT MAX(version) FROM schema_migrations").fetchone()[0] == 15
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
        tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        assert {"m5_imports", "m5_legacy_records", "m5_legacy_versions", "m5_legacy_links",
                "expenses", "expense_events", "backup_jobs", "restore_previews"} <= tables
        indexes = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='index'")}
        assert {"m5_imports_committed_normalized", "finance_daily_source_record", "adjustments_source_record"} <= indexes
