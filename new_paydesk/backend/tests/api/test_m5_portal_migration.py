"""Offline portal migration: preserve the source; publish only a valid target."""
from contextlib import closing
import hashlib
import importlib.util
import json
from pathlib import Path
import sqlite3
import subprocess
import sys

from PIL import Image
import pytest

from app.core.migrate import migrate
from app.core.security import verify_password
from app.services.backup_service import check_database

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "scripts" / "migrate_portal_db.py"
spec = importlib.util.spec_from_file_location("paydesk_portal_migration", SCRIPT)
portal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(portal)
PASSWORD = "portal-test-password"
SALT = bytes.fromhex("ab" * 16)
OLD_HASH = SALT.hex() + ":" + hashlib.pbkdf2_hmac("sha256", PASSWORD.encode(), SALT, 600_000).hex()


def fingerprints(directory):
    return {path.relative_to(directory).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest()
            for path in directory.rglob("*") if path.is_file()}


@pytest.fixture
def old_portal(tmp_path):
    source = tmp_path / "old-portal"
    source.mkdir()
    database = source / "portal # old.db"
    # Exercise the real preserved initializer rather than using the migrator's
    # expected SQL to manufacture a tautologically matching fixture.
    command = [sys.executable, "-c",
               "import sys; from legacy_harness.server import initialize; initialize(sys.argv[1])", str(database)]
    subprocess.run(command, cwd=ROOT / "backend", check=True, capture_output=True)
    pictures = source / "proof-files"
    pictures.mkdir()
    Image.new("RGB", (3, 2), (20, 80, 120)).save(pictures / "img_old.png")
    Image.new("RGB", (2, 3), (10, 30, 80)).save(pictures / "chat_old.png")
    (pictures / "archive").mkdir()
    Image.new("RGB", (1, 1), (0, 90, 0)).save(pictures / "archive" / "unreferenced.png")
    with closing(sqlite3.connect(database, isolation_level=None)) as db:
        db.execute("PRAGMA foreign_keys=ON")
        db.executemany("INSERT INTO users VALUES(?,?,?,?,?,'approved',1)", [
            ("boss", "old-boss-login", "　Ａ店长　", OLD_HASH, "boss"),
            ("employee", "old-employee-login", "员工甲", OLD_HASH, "employee"),
        ])
        db.execute("INSERT INTO shops VALUES('shop','旧门店','','active',1)")
        db.execute("INSERT INTO schedules VALUES('shift','2026-10-01','morning','employee','[\"shop\"]','active',1,1,1,1)")
        db.execute("INSERT INTO payroll_rates VALUES('employee',7000,2,1)")
        db.execute("INSERT INTO payroll_defaults VALUES('morning',2000,2,1)")
        db.execute("INSERT INTO wages VALUES('old-wage','employee','2026-10',12345,'{\"preserved\":true}')")
        db.execute("INSERT INTO sessions VALUES('old-token','boss','old-csrf',9999999999)")
        db.execute("INSERT INTO account_profiles VALUES('employee','old@example.invalid')")
        db.execute("INSERT INTO record_admins VALUES('employee')")
        for identifier, table in (("img_old", "proof_files"), ("chat_old", "chat_files")):
            payload = (pictures / f"{identifier}.png").read_bytes()
            metadata = (hashlib.sha256(payload).hexdigest(), "image/png", "png", len(payload), 1)
            if table == "proof_files":
                db.execute("INSERT INTO proof_files VALUES(?,?,?,?,?,?,?,?,?,?)",
                           (identifier, "shift", "shop", "start", "employee", *metadata))
            else:
                db.execute("INSERT INTO chat_files VALUES(?,?,?,?,?,?,?,?)", (identifier, "shop", "employee", *metadata))
        db.execute("INSERT INTO proofs VALUES('proof','shift','shop','start','employee','img_old','[]','',1,1,1)")
        db.execute("INSERT INTO proof_versions(proof_id,actor_id,reason,before_json,after_json,created_at) VALUES(?,?,?,?,?,1)",
                   ("proof", "boss", "历史保留", "null", json.dumps({"mainFile": "img_old", "extraFiles": []})))
        db.execute("INSERT INTO business_entries VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                   ("business", "shift", "shift", "shop", "employee", "refund", 300, "2026-10-01T07:00:00+08:00",
                    '["img_old"]', "", 1, 1, 1, "pending"))
        db.execute("INSERT INTO chat_messages(shop_id,sender_id,text,files_json,date,created_at) VALUES(?,?,?,?,?,1)",
                   ("shop", "employee", "旧消息", '["chat_old"]', "2026-10-01"))
    return database, pictures


def test_real_portal_baseline_migrates_accounts_finance_images_and_preserves_source(old_portal, tmp_path):
    source, pictures = old_portal
    before = fingerprints(source.parent)
    target = tmp_path / "migrated"
    report = portal.migrate_portal_db(source, target)

    assert fingerprints(source.parent) == before
    assert report["applied_versions"] == [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
    assert report["source_sha256"] == before[source.name]
    assert report["requires_relogin"] is True
    assert report["target_table_counts"]["sessions"] == 0
    assert set(report["files"]) == {"paydesk.sqlite3", "proof-files/img_old.png", "proof-files/chat_old.png",
                                     "proof-files/archive/unreferenced.png"}
    assert json.loads((target / "migration-manifest.json").read_text(encoding="utf-8")) == report
    assert check_database(target / "paydesk.sqlite3", restore=True) == report["target_table_counts"]
    for relative, item in report["files"].items():
        path = target / relative
        assert path.stat().st_size == item["size"]
        assert hashlib.sha256(path.read_bytes()).hexdigest() == item["sha256"]
    with closing(sqlite3.connect(target / "paydesk.sqlite3", isolation_level=None)) as db:
        assert db.execute("SELECT name,username,role FROM users WHERE id='boss'").fetchone() == ("A店长", "A店长", "manager")
        assert db.execute("SELECT rate_bp FROM users WHERE id='employee'").fetchone() == (7000,)
        assert verify_password(PASSWORD, db.execute("SELECT password_hash FROM users WHERE id='boss'").fetchone()[0])
        assert db.execute("SELECT employee_id,amount_cents,details_json FROM wages").fetchone() == (
            "employee", 12345, '{"preserved":true}')
        assert db.execute("SELECT count(*) FROM wage_statements").fetchone()[0] == 0
        assert db.execute("SELECT count(*) FROM wage_payments").fetchone()[0] == 0
        assert db.execute("SELECT count(*) FROM m5_imports").fetchone()[0] == 0
        assert db.execute("SELECT ad_morning_cents FROM payroll_settings").fetchone()[0] == 2000
        assert not any(row[1].startswith("wecom_") for row in db.execute("PRAGMA table_info(payroll_settings)"))
        assert db.execute("SELECT count(*) FROM wecom_outbox").fetchone()[0] == 0
        assert db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
        assert db.execute("PRAGMA foreign_key_check").fetchall() == []
        assert migrate(db) == []
    assert not list(tmp_path.glob(".paydesk-portal-*"))


@pytest.mark.parametrize("fault,message", [
    ("missing_image", "缺少"), ("image_hash", "SHA-256"), ("dangling_reference", "引用不存在"),
    ("wrong_schema", "基线"), ("extra_trigger", "基线"), ("bad_foreign_key", "外键"),
    ("bad_file_path", "元数据"), ("invalid_name", "user-defined function"),
])
def test_invalid_source_never_publishes_a_partial_target_or_changes_source(old_portal, tmp_path, fault, message):
    source, pictures = old_portal
    with closing(sqlite3.connect(source, isolation_level=None)) as db:
        if fault == "missing_image":
            (pictures / "img_old.png").unlink()
        elif fault == "image_hash":
            (pictures / "img_old.png").write_bytes(b"changed")
        elif fault == "dangling_reference":
            db.execute("UPDATE proofs SET main_file='missing'")
        elif fault == "wrong_schema":
            db.execute("ALTER TABLE proof_files ADD COLUMN unexpected TEXT")
        elif fault == "extra_trigger":
            db.execute("CREATE TRIGGER surprise AFTER INSERT ON users BEGIN DELETE FROM wages; END")
        elif fault == "bad_foreign_key":
            db.execute("UPDATE schedules SET employee_id='missing'")
        elif fault == "bad_file_path":
            db.execute("UPDATE proof_files SET extension='../png'")
        elif fault == "invalid_name":
            db.execute("UPDATE users SET name='单' WHERE id='boss'")
    before = fingerprints(source.parent)
    target = tmp_path / "invalid-target"
    with pytest.raises((portal.PortalMigrationError, sqlite3.Error), match=message):
        portal.migrate_portal_db(source, target)
    assert fingerprints(source.parent) == before
    assert not target.exists()
    assert not list(tmp_path.glob(".paydesk-portal-*"))


@pytest.mark.parametrize("suffix", ["-wal", "-journal"])
def test_nonempty_wal_or_journal_is_never_ignored_or_modified(old_portal, tmp_path, suffix):
    source, _ = old_portal
    Path(str(source) + suffix).write_bytes(b"uncheckpointed-data")
    before = fingerprints(source.parent)
    with pytest.raises(portal.PortalMigrationError, match="WAL/journal"):
        portal.migrate_portal_db(source, tmp_path / "destination")
    assert fingerprints(source.parent) == before
    assert not (tmp_path / "destination").exists()
    assert not Path(str(source) + "-shm").exists()


def test_reused_or_source_nested_target_is_rejected(old_portal, tmp_path):
    source, pictures = old_portal
    target = tmp_path / "existing"
    target.mkdir()
    keep = target / "keep.txt"
    keep.write_text("user data", encoding="utf-8")
    before = fingerprints(source.parent)
    for forbidden in (target, source, source.parent / "nested", pictures / "nested"):
        with pytest.raises(portal.PortalMigrationError, match="新目录|独立"):
            portal.migrate_portal_db(source, forbidden)
    assert keep.read_text(encoding="utf-8") == "user data"
    assert fingerprints(source.parent) == before


def test_cli_works_with_explicit_picture_root_and_outputs_a_reviewable_manifest(old_portal, tmp_path):
    source, pictures = old_portal
    target = tmp_path / "CLI target"
    result = subprocess.run([sys.executable, str(SCRIPT), "--source-db", str(source),
                             "--proof-files", str(pictures), "--destination", str(target)],
                            cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    assert result.returncode == 0, result.stderr
    payload = json.loads(result.stdout)
    assert payload["success"] is True
    assert payload["appliedVersions"] == [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
    assert Path(payload["database"]) == target / "paydesk.sqlite3"
    assert payload["fileCount"] == 4
    assert (target / "migration-manifest.json").is_file()


def test_cli_failure_leaves_source_and_target_untouched(old_portal, tmp_path):
    source, pictures = old_portal
    (pictures / "chat_old.png").unlink()
    before = fingerprints(source.parent)
    target = tmp_path / "failed-cli"
    result = subprocess.run([sys.executable, str(SCRIPT), "--source-db", str(source), "--destination", str(target)],
                            cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    assert result.returncode == 1
    assert "迁移失败" in result.stderr
    assert not result.stdout
    assert not target.exists()
    assert fingerprints(source.parent) == before
