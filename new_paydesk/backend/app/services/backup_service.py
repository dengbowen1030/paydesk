"""Consistent service-owned backups, immutable files and staged generation restore.

All callers run in the single API process. A scheduler invokes the internal
HTTP endpoint; it must never copy an active SQLite database itself.
"""
from contextlib import closing
from datetime import datetime, timezone
import hashlib
import json
import logging
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import shutil
import sqlite3
import stat
import threading
import time
import zipfile

from app.core.audit import record_audit
from app.core.db import connect_db
from app.core.errors import AppError
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.migrate import MIGRATIONS_DIR, migrate
from app.core.security import revalidate_session

LOG = logging.getLogger(__name__)
FORMAT_VERSION = 2
# Only these historical versions have a reviewed, data-preserving upgrade
# into the current schema. Do not implicitly accept new migration chains.
RESTORE_UPGRADES = {
    10: [11, 12, 13, 14, 15, 16],
    11: [12, 13, 14, 15, 16],
    12: [13, 14, 15, 16],
    13: [14, 15, 16],
    14: [15, 16],
    15: [16],
}
MAX_UPLOAD_BYTES = 8 * 1024 ** 3
MAX_EXPANDED_BYTES = 16 * 1024 ** 3
MAX_MEMBERS = 100_000
MAX_MANIFEST_BYTES = 8 * 1024 ** 2
MIN_FREE_BYTES = 64 * 1024 ** 2
RETENTION_SECONDS = 14 * 86400
SHA = re.compile(r"^[0-9a-f]{64}$")
ORIGINAL = re.compile(r"^[0-9a-f]{64}\.json$")


def now():
    return int(time.time())


def iso(value):
    return datetime.fromtimestamp(value, timezone.utc).isoformat().replace("+00:00", "Z") if value is not None else None


def dumps(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def digest(path):
    with Path(path).open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def invalid(message):
    return AppError("BACKUP_INVALID", 422, message)


def owned_path(root, relative, *, exists=False):
    """Only canonical relative paths below an owned root; never traverse links."""
    root = Path(root).resolve()
    if (not isinstance(relative, str) or not relative or "\\" in relative or ":" in relative
            or PurePosixPath(relative).is_absolute() or ".." in PurePosixPath(relative).parts
            or PurePosixPath(relative).as_posix() != relative):
        raise invalid("文件路径不合法")
    path = root.joinpath(*PurePosixPath(relative).parts)
    for candidate in (path, *path.parents):
        if candidate == root:
            break
        if candidate.is_symlink():
            raise invalid("备份路径不能包含符号链接")
    if not path.resolve().is_relative_to(root) or path.resolve() == root:
        raise invalid("文件路径超出允许目录")
    if exists and not path.is_file():
        raise invalid("备份引用的文件缺失")
    return path


def remove_owned(root, path):
    path = Path(path)
    relative = path.relative_to(Path(root)).as_posix()
    safe = owned_path(root, relative)
    if safe.is_dir():
        shutil.rmtree(safe)
    else:
        safe.unlink(missing_ok=True)


def atomic_json(path, value):
    path = Path(path)
    temporary = path.with_name(path.name + "." + secrets.token_hex(8) + ".tmp")
    try:
        with temporary.open("x", encoding="utf-8") as stream:
            stream.write(dumps(value))
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def readonly_db(path):
    connection = sqlite3.connect(Path(path).resolve().as_uri() + "?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA query_only=ON")
    connection.execute("PRAGMA trusted_schema=OFF")
    return connection


class BackupRuntime:
    def __init__(self, control_root):
        self.control_root = control_root
        self.root = control_root / "backups"
        self.active_job = None
        self.references = set()
        self.downloads = {}
        self.lock = threading.RLock()
        self.last_lock_seconds = 0.0
        self.last_restore_seconds = 0.0


def initialize(application):
    initial = application.state.initial_settings
    root = initial.db_path.parent.resolve()
    root.mkdir(parents=True, exist_ok=True)
    pointer = root / "active-data.json"
    if pointer.exists():
        if pointer.is_symlink():
            raise RuntimeError("恢复数据指针不能为符号链接")
        try:
            document = json.loads(pointer.read_text(encoding="utf-8"))
            relative = document["active"]
            if document.get("version") != 1 or not re.fullmatch(r"generations/[a-zA-Z0-9_-]+/database\.sqlite3", relative):
                raise ValueError("invalid generation")
            active = owned_path(root, relative, exists=True)
        except (ValueError, KeyError, TypeError, AppError) as error:
            raise RuntimeError("恢复数据指针无效，已停止启动以保护旧数据") from error
        application.state.settings = initial.model_copy(update={"db_path": active})
    runtime = BackupRuntime(root)
    for folder in ("snapshots", "packages", "work", "restores"):
        (runtime.root / folder).mkdir(parents=True, exist_ok=True)
    application.state.backup_runtime = runtime


def recover_interrupted_jobs(application):
    with closing(connect_db(application.state.settings.db_path)) as conn, write_tx(conn):
        conn.execute("UPDATE backup_jobs SET status='failed',completed_at=?,error=? WHERE status IN ('queued','running')",
                     (now(), "服务曾中断，任务未完成；请重新备份"))


def table_counts(connection):
    names = [row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
    return {name: connection.execute('SELECT COUNT(*) FROM "' + name.replace('"', '""') + '"').fetchone()[0] for name in names}


def verify_archive_schema(conn, version):
    # Migration checksums are metadata supplied by the archive. Verify that
    # the tables, indexes, constraints and triggers match the original schema
    # before allowing the service to run a migration against the staged copy.
    query = """SELECT type,name,tbl_name,sql FROM sqlite_master
               WHERE name NOT GLOB 'sqlite_*' ORDER BY type,name"""
    with closing(sqlite3.connect(":memory:", isolation_level=None)) as reference:
        migrate(reference, target_version=version)
        expected = reference.execute(query).fetchall()
    actual = [tuple(row) for row in conn.execute(query)]
    if actual == expected:
        return
    # scripts/migrate_portal_db.py adopts the original indented portal DDL
    # and creates schema_migrations on a single line. Match only that variant.
    portal_table = ("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, "
                    "name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at INTEGER NOT NULL)")
    if len(actual) != len(expected) or ("table", "schema_migrations", "schema_migrations", portal_table) not in actual:
        raise invalid("备份表结构与原始版本不一致")
    for saved, trusted in zip(actual, expected):
        ddl = portal_table if trusted[1] == "schema_migrations" else trusted[3]
        if saved[:3] != trusted[:3] or re.sub(r"(?m)^[ \t]+", "", saved[3] or "") != re.sub(r"(?m)^[ \t]+", "", ddl or ""):
            raise invalid("备份表结构与原始版本不一致")


def check_database(path, *, restore=False):
    with closing(readonly_db(path)) as conn:
        if [tuple(row) for row in conn.execute("PRAGMA integrity_check")] != [("ok",)]:
            raise invalid("数据库完整性检查失败")
        if conn.execute("PRAGMA foreign_key_check").fetchone() is not None:
            raise invalid("数据库外键关联检查失败")
        counts = table_counts(conn)
        if not {"users", "shops", "schedules", "sessions", "schema_migrations", "m5_imports", "payroll_shop_snapshots"} <= set(counts):
            raise invalid("不是受支持的 PayDesk M5 数据库")
        actual = {row["version"]: (row["name"], row["checksum"]) for row in conn.execute("SELECT version,name,checksum FROM schema_migrations")}
        expected = {int(path.name[:4]): (path.name, hashlib.sha256(path.read_text(encoding="utf-8").encode("utf-8")).hexdigest())
                    for path in MIGRATIONS_DIR.glob("*.sql")}
        version = len(actual)
        upgrade = RESTORE_UPGRADES.get(version)
        compatible = (restore and upgrade is not None and sorted(expected) == [*range(1, version + 1), *upgrade]
                      and actual == {v: expected[v] for v in range(1, version + 1)})
        if version != counts["schema_migrations"] or (actual != expected and not compatible):
            raise invalid("数据库迁移版本与当前服务不一致")
        if restore:
            verify_archive_schema(conn, version)
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(work_entries)")}
        required = {"id", "shift_id", "shop_id", "employee_id", "entered_at"}
        if columns != (required if version == 10 else required | {"exited_at"}):
            raise invalid("打卡记录表与迁移版本不一致")
        return counts


def upgrade_staged_copy(path, counts):
    version = counts["schema_migrations"]
    upgrade = RESTORE_UPGRADES.get(version)
    if not upgrade:
        return
    with closing(connect_db(path)) as restored:
        if migrate(restored) != upgrade:
            raise invalid("备份升级版本与预期不一致")
    expected = {**counts, "schema_migrations": upgrade[-1]}
    if version < 12:
        # Migration 12 adds two empty tables and two views. Never replace
        # existing transfer data in a v12 or newer backup with an empty default.
        expected.update(business_entry_changes=0, salary_transfer_postings=0)
    if version < 16:
        expected.update(wecom_config=1, wecom_bots=0)
    if check_database(path) != expected:
        raise invalid("备份升级后业务数据行数发生变化")


def file_references(conn, active_root):
    """Include all persisted file rows, including drafts, not unreferenced files."""
    root = Path(active_root)
    refs = {}
    for table in ("proof_files", "chat_files"):
        for row in conn.execute(f"SELECT id,extension,size,content_hash FROM {table}"):
            if row["extension"] not in {"png", "jpg", "webp"} or not re.fullmatch(r"[A-Za-z0-9_-]+", row["id"]):
                raise invalid("图片引用路径无效")
            name = f"proof-files/{row['id']}.{row['extension']}"
            meta = {"size": row["size"], "sha256": row["content_hash"]}
            if name in refs and refs[name][1] != meta:
                raise invalid("图片引用元数据冲突")
            refs[name] = (owned_path(root, name, exists=True), meta)
    for row in conn.execute("SELECT original_path,raw_sha256 FROM m5_imports WHERE source_kind='json'"):
        filename = row["original_path"]
        if not isinstance(filename, str) or not ORIGINAL.fullmatch(filename) or filename != row["raw_sha256"] + ".json":
            raise invalid("旧账原档引用无效")
        name = "import-originals/" + filename
        path = owned_path(root, name, exists=True)
        refs[name] = (path, {"size": path.stat().st_size, "sha256": row["raw_sha256"]})
    for _, meta in refs.values():
        if type(meta["size"]) is not int or meta["size"] < 0 or not isinstance(meta["sha256"], str) or not SHA.fullmatch(meta["sha256"]):
            raise invalid("文件引用校验信息无效")
    return refs


def capacity(runtime):
    disk = shutil.disk_usage(runtime.control_root)
    percent = 100 * disk.used / disk.total if disk.total else 0
    return {"totalBytes": disk.total, "usedBytes": disk.used, "freeBytes": disk.free,
            "usedPercent": round(percent, 2), "level": "critical" if percent >= 85 else "warning" if percent >= 75 else "normal"}


def need_space(root, amount):
    if shutil.disk_usage(root).free < amount + MIN_FREE_BYTES:
        raise invalid("磁盘可用空间不足，未继续写入或切换数据")


def job_item(row, runtime):
    manifest = json.loads(row["manifest_json"]) if row["manifest_json"] else {}
    archive = owned_path(runtime.root, row["archive_path"]) if row["archive_path"] else None
    return {"id": row["id"], "kind": row["kind"], "trigger": row["trigger"], "status": row["status"],
            "createdAt": iso(row["created_at"]), "completedAt": iso(row["completed_at"]), "snapshotAt": iso(row["snapshot_at"]),
            "sizeBytes": row["size_bytes"], "downloadable": row["status"] == "succeeded" and archive is not None and archive.is_file(),
            "error": row["error"], "offsiteStatus": row["offsite_status"], "fileCount": len(manifest.get("files", {}))}


def get_job(application, identifier):
    with closing(readonly_db(application.state.settings.db_path)) as conn:
        row = conn.execute("SELECT * FROM backup_jobs WHERE id=?", (identifier,)).fetchone()
        if row is None:
            raise AppError("NOT_FOUND", 404, "备份任务不存在")
        return {"job": job_item(row, application.state.backup_runtime)}


def overview(application):
    runtime = application.state.backup_runtime
    configured = application.state.settings.offsite_dir is not None
    with closing(readonly_db(application.state.settings.db_path)) as conn:
        rows = conn.execute("SELECT * FROM backup_jobs ORDER BY created_at DESC,rowid DESC LIMIT 100").fetchall()
    jobs = [job_item(row, runtime) for row in rows]
    successful = next((row for row in rows if row["status"] == "succeeded"), None)
    synced = next((row for row in rows if row["offsite_status"] == "succeeded"), None)
    remote_latest = next((row for row in rows if row["offsite_status"] != "not_configured"), None)
    offsite = {"configured": configured, "status": (remote_latest["offsite_status"] if remote_latest else "not_synced") if configured else "not_configured",
               "lastSuccessAt": iso(synced["completed_at"]) if synced else None,
               "error": remote_latest["offsite_error"] if configured and remote_latest else None}
    disk = capacity(runtime)
    alerts = []
    if disk["level"] != "normal":
        alerts.append({"code": "CAPACITY_85" if disk["level"] == "critical" else "CAPACITY_75",
                       "level": disk["level"], "message": "磁盘使用率已达85%，仅清理过期临时包，请安排扩容" if disk["level"] == "critical" else "磁盘使用率已达75%，请关注容量"})
    if not configured:
        alerts.append({"code": "OFFSITE_NOT_CONFIGURED", "level": "warning", "message": "异地备份目标未配置，目前只有本机备份"})
    elif offsite["status"] == "failed":
        alerts.append({"code": "OFFSITE_FAILED", "level": "critical", "message": offsite["error"] or "异地同步失败"})
    if rows and rows[0]["status"] == "failed":
        alerts.append({"code": "BACKUP_FAILED", "level": "critical", "message": rows[0]["error"] or "最近一次备份失败"})
    alerts.append({"code": "NOTIFICATION_NOT_CONFIGURED", "level": "info", "message": "外部通知通道未配置，告警在管理台显示"})
    recoverable = next((row for row, item in zip(rows, jobs)
                        if row["status"] == "succeeded" and (item["downloadable"] or row["offsite_status"] == "succeeded")), None)
    return {"jobs": jobs, "capacity": disk, "offsite": offsite, "alerts": alerts,
            "lastSuccessAt": iso(successful["completed_at"]) if successful else None,
            "recoverableAt": iso(recoverable["snapshot_at"]) if recoverable else None,
            "maintenance": application.state.maintenance_gate.maintaining,
            "snapshotRetentionDays": 14, "fullArchiveLimit": 1}


def create_job(request, body, *, internal=False):
    application = request.app
    runtime = application.state.backup_runtime
    key = request.headers["X-Request-Id"]
    payload = {"kind": "snapshot", "reason": "定时备份"} if internal else body.model_dump(mode="json", by_alias=True)
    hashed = hashlib.sha256(dumps(payload).encode()).hexdigest()
    endpoint = "POST /internal/backups" if internal else "POST /backups"
    with runtime.lock:
        with closing(connect_db(application.state.settings.db_path)) as conn, write_tx(conn):
            actor = None if internal else revalidate_session(request, conn, manager=True)
            if actor:
                intent = {"request_id": key, "user_id": actor["id"], "endpoint": endpoint, "request_hash": hashed}
                prior = replay(conn, **intent)
                if prior:
                    return prior.body, None
            else:
                # Internal callers have no user FK. Stable keyed ids provide
                # replay for their fixed snapshot operation without fake users.
                identifier = "scheduled_" + hashlib.sha256(key.encode()).hexdigest()[:32]
                prior = conn.execute("SELECT * FROM backup_jobs WHERE id=?", (identifier,)).fetchone()
                if prior:
                    return {"job": job_item(prior, runtime)}, None
            if runtime.active_job is not None:
                raise AppError("BACKUP_BUSY", 409, "已有备份作业进行中，请等待完成")
            identifier = identifier if internal else "backup_" + secrets.token_hex(16)
            conn.execute("INSERT INTO backup_jobs(id,kind,trigger,status,actor_id,created_at,offsite_status) VALUES(?,?,?,'queued',?,?,?)",
                         (identifier, payload["kind"], "scheduled" if internal else "manual", actor["id"] if actor else None,
                          now(), "not_synced" if application.state.settings.offsite_dir is not None else "not_configured"))
            record_audit(conn, actor_id=actor["id"] if actor else None, action="backup.create", target_type="backup", target_id=identifier,
                         reason=payload["reason"], after={"kind": payload["kind"], "trigger": "scheduled" if internal else "manual"})
            result = {"job": job_item(conn.execute("SELECT * FROM backup_jobs WHERE id=?", (identifier,)).fetchone(), runtime)}
            if actor:
                remember(conn, **intent, response=StoredResponse(202, result))
        runtime.active_job = identifier
    return result, identifier


def update_job(application, identifier, **fields):
    with closing(connect_db(application.state.settings.db_path)) as conn, write_tx(conn):
        conn.execute("UPDATE backup_jobs SET " + ",".join(name + "=?" for name in fields) + " WHERE id=?", (*fields.values(), identifier))


def sync_offsite(application, identifier, manifest, files):
    target = application.state.settings.offsite_dir
    if target is None:
        return "not_configured", None
    runtime = application.state.backup_runtime
    try:
        target = Path(target).resolve()
        if target == runtime.control_root or target.is_relative_to(runtime.control_root) or runtime.control_root.is_relative_to(target):
            raise invalid("异地目标不能位于业务数据目录内或作为其父目录")
        target.mkdir(parents=True, exist_ok=True)
        objects = target / "objects"
        snapshots = target / "snapshots"
        objects.mkdir(exist_ok=True)
        snapshots.mkdir(exist_ok=True)
        for name, source in files.items():
            meta = manifest["files"][name]
            destination = owned_path(target, "objects/" + meta["sha256"])
            if destination.exists():
                if destination.stat().st_size != meta["size"] or digest(destination) != meta["sha256"]:
                    raise invalid("异地已有对象校验失败")
                continue
            need_space(target, meta["size"])
            temporary = objects / (meta["sha256"] + "." + secrets.token_hex(8) + ".tmp")
            try:
                shutil.copyfile(source, temporary)
                if temporary.stat().st_size != meta["size"] or digest(temporary) != meta["sha256"]:
                    raise invalid("异地增量同步校验失败")
                os.replace(temporary, destination)
            finally:
                temporary.unlink(missing_ok=True)
        atomic_json(owned_path(target, "snapshots/" + identifier + ".json"), manifest)
        return "succeeded", None
    except Exception as error:
        LOG.exception("Offsite backup failed for %s", identifier)
        message = error.message if isinstance(error, AppError) else "异地目标无法写入或校验失败，请检查配置与可用空间"
        return "failed", message


def prune(application):
    """Never remove business files, originals, active tasks or the last snapshot."""
    runtime = application.state.backup_runtime
    with runtime.lock, closing(connect_db(application.state.settings.db_path)) as conn, write_tx(conn):
        rows = conn.execute("SELECT * FROM backup_jobs WHERE status='succeeded' ORDER BY created_at DESC,rowid DESC").fetchall()
        full_kept = False
        snapshot_kept = False
        for row in rows:
            if row["archive_path"]:
                path = owned_path(runtime.root, row["archive_path"])
                if path.is_file():
                    if not full_kept:
                        full_kept = True
                    elif not runtime.downloads.get(row["id"]) and row["id"] != runtime.active_job:
                        path.unlink()
                        conn.execute("UPDATE backup_jobs SET archive_path=NULL WHERE id=?", (row["id"],))
            if row["snapshot_path"]:
                path = owned_path(runtime.root, row["snapshot_path"])
                if path.is_file():
                    if not snapshot_kept:
                        snapshot_kept = True
                    elif row["created_at"] < now() - RETENTION_SECONDS and row["id"] != runtime.active_job:
                        path.unlink()
                        path.with_suffix(".manifest.json").unlink(missing_ok=True)
                        conn.execute("UPDATE backup_jobs SET snapshot_path=NULL WHERE id=?", (row["id"],))
        # Expired restore previews are uncommitted temporary packages, never the
        # active generation. Keep valid previews for one day for user review.
        for row in conn.execute("SELECT id,staged_dir FROM restore_previews WHERE status!='applied' AND created_at<?", (now() - 86400,)):
            path = owned_path(runtime.root, row["staged_dir"])
            if path.exists():
                remove_owned(runtime.root, path)
            conn.execute("UPDATE restore_previews SET status='invalid',version=version+1 WHERE id=?", (row["id"],))
        # Only failed/interrupted job-owned work directories older than one day.
        for row in conn.execute("SELECT id FROM backup_jobs WHERE status='failed' AND created_at<?", (now() - 86400,)):
            if row["id"] != runtime.active_job:
                path = owned_path(runtime.root, "work/" + row["id"])
                if path.exists():
                    remove_owned(runtime.root, path)


def run_backup(application, identifier):
    runtime = application.state.backup_runtime
    work = owned_path(runtime.root, "work/" + identifier)
    try:
        work.mkdir(exist_ok=False)
        update_job(application, identifier, status="running")
        snapshot_at = now()
        snapshot = work / "database.sqlite3"
        started = time.monotonic()
        # No BEGIN IMMEDIATE on the source while sqlite3.backup() runs: SQLite
        # would wait on its own transaction. The global API write lock suffices.
        with write_lock:
            with closing(connect_db(application.state.settings.db_path)) as source, closing(sqlite3.connect(snapshot)) as target:
                source.backup(target)
                target.execute("DELETE FROM sessions")
                target.commit()
            with closing(readonly_db(snapshot)) as frozen:
                refs = file_references(frozen, application.state.settings.db_path.parent)
            runtime.references = {path for path, _ in refs.values()}
        runtime.last_lock_seconds = time.monotonic() - started
        counts = check_database(snapshot)
        files = {"database.sqlite3": snapshot, **{name: path for name, (path, _) in refs.items()}}
        meta = {"database.sqlite3": {"size": snapshot.stat().st_size, "sha256": digest(snapshot)}}
        for name, (path, expected) in refs.items():
            if path.stat().st_size != expected["size"] or digest(path) != expected["sha256"]:
                raise invalid("备份引用文件缺失或校验失败")
            meta[name] = expected
        manifest = {"version": FORMAT_VERSION, "snapshotAt": iso(snapshot_at), "tables": counts, "files": meta}
        snapshot_relative = "snapshots/" + identifier + ".sqlite3"
        published_snapshot = owned_path(runtime.root, snapshot_relative)
        os.replace(snapshot, published_snapshot)
        files["database.sqlite3"] = published_snapshot
        atomic_json(published_snapshot.with_suffix(".manifest.json"), manifest)
        with closing(readonly_db(application.state.settings.db_path)) as conn:
            kind = conn.execute("SELECT kind FROM backup_jobs WHERE id=?", (identifier,)).fetchone()[0]
        archive_relative = None
        size = published_snapshot.stat().st_size
        if kind == "full":
            need_space(runtime.root, sum(item["size"] for item in meta.values()))
            archive_relative = "packages/" + identifier + ".zip"
            archive_path = owned_path(runtime.root, archive_relative)
            temporary = work / "package.zip"
            with zipfile.ZipFile(temporary, "x", zipfile.ZIP_DEFLATED, allowZip64=True) as archive:
                for name, path in files.items():
                    archive.write(path, name)
                archive.writestr("manifest.json", dumps(manifest))
            # CRC plus previously hashed immutable inputs; restoration validates
            # full hashes again before any activation.
            with zipfile.ZipFile(temporary) as archive:
                if archive.testzip() is not None:
                    raise invalid("完整备份压缩校验失败")
            os.replace(temporary, archive_path)
            size = archive_path.stat().st_size
        update_job(application, identifier, snapshot_at=snapshot_at, snapshot_path=snapshot_relative,
                   manifest_json=dumps(manifest), archive_path=archive_relative, size_bytes=size,
                   offsite_status="running" if application.state.settings.offsite_dir is not None else "not_configured")
        remote_status, remote_error = sync_offsite(application, identifier, manifest, files)
        update_job(application, identifier, status="succeeded", completed_at=now(), offsite_status=remote_status, offsite_error=remote_error)
        prune(application)
    except Exception as error:
        LOG.exception("Backup failed for %s", identifier)
        message = error.message if isinstance(error, AppError) else "备份创建失败，请检查磁盘空间、文件与服务日志"
        update_job(application, identifier, status="failed", completed_at=now(), error=message)
    finally:
        with runtime.lock:
            runtime.references.clear()
            runtime.active_job = None
        if work.exists():
            remove_owned(runtime.root, work)
        # Failure (including low-space failure) still applies the narrow safe
        # retention policy; the latest valid snapshot/package remains protected.
        try:
            prune(application)
        except (OSError, sqlite3.Error, AppError):
            LOG.exception("Backup retention cleanup could not complete")


def acquire_download(application, identifier):
    runtime = application.state.backup_runtime
    with runtime.lock, closing(readonly_db(application.state.settings.db_path)) as conn:
        row = conn.execute("SELECT * FROM backup_jobs WHERE id=? AND status='succeeded'", (identifier,)).fetchone()
        if row is None or not row["archive_path"]:
            raise AppError("NOT_FOUND", 404, "完整备份包不存在或已按保留策略清理")
        path = owned_path(runtime.root, row["archive_path"], exists=True)
        runtime.downloads[identifier] = runtime.downloads.get(identifier, 0) + 1
        return path


def release_download(application, identifier):
    runtime = application.state.backup_runtime
    with runtime.lock:
        runtime.downloads[identifier] = max(0, runtime.downloads.get(identifier, 1) - 1)
    prune(application)


def validate_directory(root, manifest):
    root = Path(root)
    files = manifest.get("files", {})
    for name, meta in files.items():
        path = owned_path(root, name, exists=True)
        if path.stat().st_size != meta["size"] or digest(path) != meta["sha256"]:
            raise invalid("恢复文件大小或 SHA-256 校验失败")
    counts = check_database(root / "database.sqlite3", restore=True)
    if counts != manifest.get("tables"):
        raise invalid("数据库行数与备份清单不一致")
    with closing(readonly_db(root / "database.sqlite3")) as conn:
        refs = file_references(conn, root)
    if set(refs) | {"database.sqlite3"} != set(files):
        raise invalid("数据库引用文件与备份清单不一致")
    for name, (_, meta) in refs.items():
        if files[name] != meta:
            raise invalid("数据库引用哈希或大小与清单不一致")
    return counts


def unpack_and_validate(archive_path, destination):
    """Only extracts into a new owned staging directory; never touches active DB."""
    destination = Path(destination)
    if destination.exists():
        raise invalid("恢复暂存目录必须为新目录")
    try:
        with zipfile.ZipFile(archive_path) as archive:
            entries = archive.infolist()
            names = [entry.filename for entry in entries]
            if len(entries) > MAX_MEMBERS or len(names) != len(set(names)) or "manifest.json" not in names:
                raise invalid("备份成员数量、重名或清单无效")
            manifest_info = archive.getinfo("manifest.json")
            if manifest_info.file_size > MAX_MANIFEST_BYTES:
                raise invalid("备份清单过大")
            manifest = json.loads(archive.read(manifest_info))
            if not isinstance(manifest, dict) or manifest.get("version") != FORMAT_VERSION or not isinstance(manifest.get("files"), dict):
                raise invalid("不支持的备份格式版本")
            files = manifest["files"]
            if "database.sqlite3" not in files or set(names) != set(files) | {"manifest.json"}:
                raise invalid("备份成员与清单不一致")
            total = sum(entry.file_size for entry in entries)
            if total > MAX_EXPANDED_BYTES:
                raise invalid("备份解压总量超过允许上限")
            need_space(destination.parent, total)
            for entry in entries:
                name = entry.filename
                owned_path(destination, name)
                if (entry.is_dir() or stat.S_ISLNK(entry.external_attr >> 16) or entry.flag_bits & 1
                        or not (name in {"manifest.json", "database.sqlite3"}
                                or re.fullmatch(r"proof-files/[A-Za-z0-9_-]+\.(png|jpg|webp)", name)
                                or re.fullmatch(r"import-originals/[0-9a-f]{64}\.json", name))):
                    raise invalid("备份包含非法路径、链接或加密成员")
                if name != "manifest.json":
                    meta = files[name]
                    if (not isinstance(meta, dict) or set(meta) != {"size", "sha256"}
                            or type(meta["size"]) is not int or meta["size"] != entry.file_size
                            or not isinstance(meta["sha256"], str) or not SHA.fullmatch(meta["sha256"])):
                        raise invalid("备份文件校验清单无效")
            destination.mkdir()
            for entry in entries:
                if entry.filename == "manifest.json":
                    continue
                path = owned_path(destination, entry.filename)
                path.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(entry) as source, path.open("xb") as target:
                    shutil.copyfileobj(source, target, length=1024 * 1024)
        validate_directory(destination, manifest)
        return manifest
    except AppError:
        raise
    except (OSError, ValueError, KeyError, TypeError, sqlite3.Error, zipfile.BadZipFile, RuntimeError) as error:
        raise invalid("备份包无法解析或完整性校验失败") from error


def register_preview(request, upload, root, raw_hash):
    application = request.app
    runtime = application.state.backup_runtime
    endpoint = "POST /backups/restore/preview"
    key = request.headers["X-Request-Id"]
    with closing(connect_db(application.state.settings.db_path)) as conn, write_tx(conn):
        actor = revalidate_session(request, conn, manager=True)
        intent = {"request_id": key, "user_id": actor["id"], "endpoint": endpoint, "request_hash": raw_hash}
        previous = replay(conn, **intent)
        if previous:
            remove_owned(runtime.root, root)
            return previous.body
    started = time.monotonic()
    manifest = unpack_and_validate(upload, root / "data")
    runtime.last_restore_seconds = time.monotonic() - started
    upload.unlink()
    identifier = root.name
    report = {"id": identifier, "version": 1, "status": "validated", "snapshotAt": manifest.get("snapshotAt"),
              "fileCount": len(manifest["files"]), "sizeBytes": sum(meta["size"] for meta in manifest["files"].values()),
              "tableCounts": manifest["tables"], "findings": [], "canApply": True, "requiresRelogin": True}
    with closing(connect_db(application.state.settings.db_path)) as conn, write_tx(conn):
        actor = revalidate_session(request, conn, manager=True)
        # Another request using the same intent may have finished while the ZIP
        # was checked. Reuse it and discard this duplicate temporary generation.
        previous = replay(conn, **intent)
        if previous:
            remove_owned(runtime.root, root)
            return previous.body
        conn.execute("INSERT INTO restore_previews(id,staged_dir,manifest_json,report_json,status,created_by,created_at) VALUES(?,?,?,?,'validated',?,?)",
                     (identifier, (root / "data").relative_to(runtime.root).as_posix(), dumps(manifest), dumps(report), actor["id"], now()))
        record_audit(conn, actor_id=actor["id"], action="restore.preview", target_type="restore", target_id=identifier,
                     after={"fileCount": report["fileCount"], "snapshotAt": report["snapshotAt"]})
        remember(conn, **intent, response=StoredResponse(200, report))
    return report


async def receive_restore(request):
    from starlette.concurrency import run_in_threadpool
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/zip":
        raise invalid("恢复上传须为 application/zip")
    length = request.headers.get("content-length")
    if length is not None:
        try:
            if not 0 < int(length) <= MAX_UPLOAD_BYTES:
                raise invalid("恢复包为空或超过8GiB上传上限")
        except ValueError as error:
            raise invalid("恢复上传长度无效") from error
    runtime = request.app.state.backup_runtime
    root = owned_path(runtime.root, "restores/restore_" + secrets.token_hex(16))
    root.mkdir()
    upload = root / "upload.zip"
    total = 0
    checked = 0
    hashed = hashlib.sha256()
    try:
        need_space(runtime.root, 0)
        with upload.open("xb") as stream:
            async for chunk in request.stream():
                total += len(chunk)
                if total > MAX_UPLOAD_BYTES:
                    raise invalid("恢复包超过8GiB上传上限")
                if total - checked >= 8 * 1024 * 1024:
                    need_space(runtime.root, len(chunk))
                    checked = total
                stream.write(chunk)
                hashed.update(chunk)
        if total == 0:
            raise invalid("恢复包不能为空")
        return await run_in_threadpool(register_preview, request, upload, root, hashed.hexdigest())
    except BaseException:
        if root.exists():
            remove_owned(runtime.root, root)
        raise


def apply_restore(request, identifier, body):
    application = request.app
    runtime = application.state.backup_runtime
    intent_hash = hashlib.sha256(dumps({"id": identifier, **body.model_dump(mode="json", by_alias=True)}).encode()).hexdigest()
    intent_key = request.headers["X-Request-Id"]
    with closing(connect_db(application.state.settings.db_path)) as conn, write_tx(conn):
        actor = revalidate_session(request, conn, manager=True)
        intent = {"request_id": intent_key, "user_id": actor["id"], "endpoint": "POST /backups/restore/{id}/apply", "request_hash": intent_hash}
        previous = replay(conn, **intent)
        if previous:
            return previous.body
        row = conn.execute("SELECT * FROM restore_previews WHERE id=?", (identifier,)).fetchone()
        if row is None:
            raise AppError("NOT_FOUND", 404, "恢复预览不存在，请重新上传")
        if row["version"] != body.version or row["status"] != "validated":
            raise AppError("VERSION_CONFLICT", 409, "恢复预览已变化或过期，请重新上传校验")
        manifest = json.loads(row["manifest_json"])
        staged = owned_path(runtime.root, row["staged_dir"])
    counts = validate_directory(staged, manifest)
    with runtime.lock:
        if runtime.active_job is not None:
            raise AppError("BACKUP_BUSY", 409, "备份正在进行，完成后再恢复")
    owner = getattr(request.state, "paydesk_request_token", None)
    with application.state.maintenance_gate.exclusive(owner), write_lock:
        # All earlier requests, including those that opened their DB before
        # waiting for write_lock, have completed and closed their connections.
        with closing(connect_db(application.state.settings.db_path)) as conn, write_tx(conn):
            actor = revalidate_session(request, conn, manager=True)
            current = conn.execute("SELECT status,version FROM restore_previews WHERE id=?", (identifier,)).fetchone()
            if current is None or current["status"] != "validated" or current["version"] != body.version:
                raise AppError("VERSION_CONFLICT", 409, "恢复预览已变化，请重新校验")
        generation = "generation_" + secrets.token_hex(16)
        destination = owned_path(runtime.control_root, "generations/" + generation)
        destination.parent.mkdir(exist_ok=True)
        result = {"success": True, "restoredAt": iso(now()), "rollbackAvailable": True, "requiresRelogin": True}
        # Mutate only the staged COPY. Uploaded packages cannot smuggle live
        # sessions, even if their hashes and row counts were self-consistent.
        upgrade_staged_copy(staged / "database.sqlite3", counts)
        with closing(connect_db(staged / "database.sqlite3")) as restored, write_tx(restored):
            restored.execute("DELETE FROM sessions")
            # Never let a restored snapshot deliver historical messages or
            # inherit a live webhook. The manager must review routes again.
            restored.execute("UPDATE wecom_config SET routes_json='{}',version=version+1 WHERE id=1")
            restored.execute("UPDATE wecom_bots SET enabled=0")
            restored.execute("UPDATE wecom_outbox SET status='cancelled',in_flight=0,"
                             "last_error='备份恢复后已暂停历史发送' WHERE status='pending'")
            restored.execute("UPDATE backup_jobs SET status='failed',completed_at=?,error=? WHERE status IN ('queued','running')",
                             (now(), "恢复包中的历史任务未完成，请重新备份"))
            restored_actor = actor["id"] if restored.execute("SELECT 1 FROM users WHERE id=?", (actor["id"],)).fetchone() else None
            record_audit(restored, actor_id=restored_actor, action="restore.apply", target_type="restore", target_id=identifier,
                         reason=body.reason, after={"snapshotAt": manifest.get("snapshotAt"), "requiresRelogin": True})
            if restored_actor:
                # Keep a retry receipt if the same manager logs in again.
                old_intent = restored.execute("SELECT 1 FROM idempotency_keys WHERE user_id=? AND request_id=?", (restored_actor, intent_key)).fetchone()
                if not old_intent:
                    remember(restored, **intent, response=StoredResponse(200, result))
        with closing(connect_db(staged / "database.sqlite3")) as restored:
            restored.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        staged.rename(destination)
        pointer_path = runtime.control_root / "active-data.json"
        old_settings = application.state.settings
        pointer = {"version": 1, "active": (destination / "database.sqlite3").relative_to(runtime.control_root).as_posix(),
                   "previous": old_settings.db_path.relative_to(runtime.control_root).as_posix(),
                   "restoredAt": result["restoredAt"], "restoreId": identifier}
        try:
            atomic_json(pointer_path, pointer)
        except BaseException:
            # No activation happened; preserve the validated preview for retry.
            destination.rename(staged)
            raise
        application.state.settings = old_settings.model_copy(update={"db_path": destination / "database.sqlite3"})
        application.state.signing_key = secrets.token_bytes(32)
        # Mark the previous database for a deliberate operator rollback. It is
        # closed and preserved, never deleted or overwritten by this operation.
        try:
            with closing(connect_db(old_settings.db_path)) as previous, write_tx(previous):
                previous.execute("UPDATE restore_previews SET status='applied',applied_at=?,version=version+1 WHERE id=?", (now(), identifier))
                record_audit(previous, actor_id=actor["id"], action="restore.switch", target_type="restore", target_id=identifier,
                             reason=body.reason, after=result)
        except sqlite3.Error:
            LOG.exception("Could not annotate preserved pre-restore database")
        return result


def diagnostics(application):
    """No write transactions, no recalculation, no automatic repair."""
    findings = []
    counts = {}
    file_count = 0
    def issue(code, message, count=1, level="error"):
        findings.append({"code": code, "level": level, "message": message, "count": count})
    try:
        with write_lock, closing(readonly_db(application.state.settings.db_path)) as conn:
            conn.execute("BEGIN")
            if [tuple(row) for row in conn.execute("PRAGMA integrity_check")] != [("ok",)]:
                issue("DATABASE_INTEGRITY", "数据库完整性检查失败")
            foreign = conn.execute("PRAGMA foreign_key_check").fetchall()
            if foreign:
                issue("DATABASE_FOREIGN_KEYS", "存在断开的数据库关联", len(foreign))
            counts = table_counts(conn)
            try:
                refs = file_references(conn, application.state.settings.db_path.parent)
            except AppError as error:
                refs = {}
                issue("REFERENCE_FILES", error.message)
            snapshot_errors = 0
            for row in conn.execute("SELECT amount_cents,snapshot_json FROM payroll_shop_snapshots"):
                try:
                    if json.loads(row["snapshot_json"])["calculation"]["amountCents"] != row["amount_cents"]:
                        snapshot_errors += 1
                except (ValueError, KeyError, TypeError):
                    snapshot_errors += 1
            if snapshot_errors:
                issue("PAYROLL_SNAPSHOT", "冻结工资金额与保存明细不一致", snapshot_errors)
            historical = conn.execute("""SELECT COUNT(*) FROM m5_legacy_records r LEFT JOIN m5_legacy_versions v
                ON v.record_id=r.id AND v.version=r.version WHERE v.record_id IS NULL
                OR v.content_hash!=r.content_hash OR v.source_json!=r.source_json
                OR v.calculated_cents IS NOT r.calculated_cents OR v.calculation_json!=r.calculation_json""").fetchone()[0]
            if historical:
                issue("HISTORY_VERSION", "历史当前记录与保留版本不一致", historical)
            archive_errors = sum(hashlib.sha256(row["normalized_json"].encode("utf-8")).hexdigest() != row["normalized_sha256"]
                                 for row in conn.execute("SELECT normalized_json,normalized_sha256 FROM m5_imports WHERE source_kind='json'"))
            if archive_errors:
                issue("HISTORY_ARCHIVE", "历史规范化归档与保存哈希不一致", archive_errors)
            published = conn.execute("""SELECT COUNT(*) FROM wage_statements s LEFT JOIN wages w ON w.id='statement_'||s.id
                WHERE s.published_at IS NOT NULL AND (w.id IS NULL OR s.employee_id!=w.employee_id
                OR s.month!=w.month OR s.amount_cents!=w.amount_cents)""").fetchone()[0]
            if published:
                issue("PUBLISHED_WAGES", "已公布工资与员工可见记录不一致", published)
        for path, meta in refs.values():
            file_count += 1
            if not path.is_file() or path.stat().st_size != meta["size"] or digest(path) != meta["sha256"]:
                issue("FILE_HASH", "图片或原始旧账文件缺失、大小或哈希不一致")
    except (sqlite3.Error, OSError, ValueError, TypeError):
        issue("DIAGNOSTIC_INCOMPLETE", "诊断未能完成，请查看服务日志与文件权限")
    status = overview(application)
    for alert in status["alerts"]:
        issue(alert["code"], alert["message"], 0, "warning" if alert["level"] in {"warning", "critical"} else "info")
    return {"checkedAt": iso(now()), "readOnly": True, "ok": not any(item["level"] == "error" for item in findings),
            "findings": findings, "tableCounts": counts, "fileCount": file_count}


def assemble_offsite_archive(offsite_root, identifier, output):
    """Materialize a portable ZIP from a verified incremental snapshot.

    Reads only the selected offsite snapshot, never a live database. This is
    useful for a mounted backup target or an administrator recovery utility.
    """
    if not re.fullmatch(r"(?:backup|scheduled)_[a-z0-9]+", identifier):
        raise invalid("异地快照编号无效")
    root = Path(offsite_root).resolve()
    manifest = json.loads(owned_path(root, "snapshots/" + identifier + ".json", exists=True).read_text(encoding="utf-8"))
    files = manifest["files"]
    with zipfile.ZipFile(output, "x", zipfile.ZIP_DEFLATED, allowZip64=True) as archive:
        for name, meta in files.items():
            source = owned_path(root, "objects/" + meta["sha256"], exists=True)
            if source.stat().st_size != meta["size"] or digest(source) != meta["sha256"]:
                raise invalid("异地对象损坏，不能生成恢复包")
            archive.write(source, name)
        archive.writestr("manifest.json", dumps(manifest))
