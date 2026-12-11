"""Migrate a stopped, known portal database into a NEW independent directory.

The source is opened immutable/read-only, so SQLite cannot create a source SHM
file. Nonempty WAL/journal files are refused: stop portal normally and obtain a
checkpointed offline database first. This is not an online backup or WAL repair
tool. No source account, financial row, image, or session is modified.
"""
from __future__ import annotations

import argparse
from contextlib import closing
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import shutil
import sqlite3
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from PIL import Image

from app.core.migrate import MIGRATIONS_DIR, migrate

BASELINE = MIGRATIONS_DIR / "0001_legacy_baseline.sql"
DB_NAME = "paydesk.sqlite3"
FORMATS = {"png": ("PNG", "image/png"), "jpg": ("JPEG", "image/jpeg"),
           "webp": ("WEBP", "image/webp")}


class PortalMigrationError(ValueError):
    """The source is unsupported/inconsistent or the destination is unsafe."""


def sha256(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def _linked(path: Path) -> bool:
    return path.is_symlink() or path.is_junction()


def _offline_fingerprint(source: Path) -> dict:
    sidecars = {}
    for suffix in ("-wal", "-journal", "-shm"):
        path = Path(str(source) + suffix)
        if _linked(path):
            raise PortalMigrationError("源数据库旁文件不能是链接")
        if path.exists():
            if not path.is_file():
                raise PortalMigrationError("源数据库旁文件类型异常")
            if suffix != "-shm" and path.stat().st_size:
                raise PortalMigrationError("发现非空 WAL/journal；请先正常停止旧 portal 并取得一致离线快照，不能忽略未合并数据")
            sidecars[suffix] = (path.stat().st_size, sha256(path))
    return {"size": source.stat().st_size, "sha256": sha256(source), "sidecars": sidecars}


def _schema(connection: sqlite3.Connection) -> dict:
    return {(kind, name, table): re.sub(r"\s+", " ", sql or "").strip()
            for kind, name, table, sql in connection.execute(
                "SELECT type,name,tbl_name,sql FROM sqlite_master")
            if not name.startswith("sqlite_stat")}


def _validate_baseline(connection: sqlite3.Connection) -> list[str]:
    # Compare the trusted schema including CHECK/UNIQUE/partial indexes. Merely
    # finding a users table is not permission to mark an arbitrary DB as v1.
    with closing(sqlite3.connect(":memory:")) as expected:
        expected.executescript(BASELINE.read_text(encoding="utf-8"))
        baseline = _schema(expected)
    actual = _schema(connection)
    if actual != baseline:
        missing = len(baseline.keys() - actual.keys())
        extra = len(actual.keys() - baseline.keys())
        different = sum(actual[key] != sql for key, sql in baseline.items() if key in actual)
        raise PortalMigrationError(
            f"旧库不匹配受支持的 portal 基线（缺少对象{missing}、额外对象{extra}、定义不同{different}）；未登记版本，未修改源库")
    return sorted(name for kind, name, _ in baseline if kind == "table" and not name.startswith("sqlite_"))


def _integrity(connection: sqlite3.Connection) -> None:
    if connection.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise PortalMigrationError("数据库完整性检查失败")
    if connection.execute("PRAGMA foreign_key_check").fetchone() is not None:
        raise PortalMigrationError("数据库存在断开的外键关联")


def _counts(connection: sqlite3.Connection, tables: list[str]) -> dict[str, int]:
    return {name: connection.execute('SELECT count(*) FROM "' + name.replace('"', '""') + '"').fetchone()[0]
            for name in tables}


def _array(raw: str, label: str) -> list[str]:
    try:
        value = json.loads(raw)
    except (TypeError, ValueError) as error:
        raise PortalMigrationError(f"{label} 图片引用JSON无效") from error
    if not isinstance(value, list) or any(not isinstance(item, str) or not item for item in value):
        raise PortalMigrationError(f"{label} 图片引用列表无效")
    return value


def _file_references(connection: sqlite3.Connection) -> dict[str, dict]:
    files: dict[str, dict] = {}
    known: dict[str, set[str]] = {}
    for table in ("proof_files", "chat_files"):
        known[table] = set()
        for identifier, extension, size, digest, mime in connection.execute(
                f"SELECT id,extension,size,content_hash,content_type FROM {table}"):
            if (not isinstance(identifier, str) or re.fullmatch(r"[A-Za-z0-9_-]{1,128}", identifier) is None
                    or extension not in FORMATS or type(size) is not int or not 0 < size <= 8 * 1024 * 1024
                    or not isinstance(digest, str) or re.fullmatch(r"[0-9a-f]{64}", digest) is None
                    or mime != FORMATS[extension][1]):
                raise PortalMigrationError("图片元数据含非法路径、类型、大小或哈希")
            name = f"{identifier}.{extension}"
            metadata = {"size": size, "sha256": digest, "format": FORMATS[extension][0]}
            if name in files and files[name] != metadata:
                raise PortalMigrationError("不同图片表存在同名但内容不同的文件")
            files[name] = metadata
            known[table].add(identifier)

    def require(identifiers, table, label):
        if any(not isinstance(identifier, str) or identifier not in known[table] for identifier in identifiers):
            raise PortalMigrationError(f"{label} 引用不存在的图片元数据")

    for main, extras in connection.execute("SELECT main_file,extra_files FROM proofs"):
        require([main, *_array(extras, "上下班凭证")], "proof_files", "上下班凭证")
    for (raw,) in connection.execute("SELECT files_json FROM business_entries"):
        require(_array(raw, "分类业务"), "proof_files", "分类业务")
    for (raw,) in connection.execute("SELECT files_json FROM chat_messages"):
        require(_array(raw, "群聊"), "chat_files", "群聊")
    # Prior versions can still refer to superseded images; they must remain
    # recoverable even when the latest record no longer uses them.
    for table, kind in (("proof_versions", "proof_files"), ("business_versions", "proof_files")):
        for before, after in connection.execute(f"SELECT before_json,after_json FROM {table}"):
            for raw in (before, after):
                if raw is None:
                    continue
                try:
                    document = json.loads(raw)
                except (TypeError, ValueError) as error:
                    raise PortalMigrationError("图片历史版本JSON无效") from error
                if document is None:
                    continue
                if not isinstance(document, dict):
                    raise PortalMigrationError("图片历史版本结构无效")
                ids = []
                if "mainFile" in document:
                    ids.append(document["mainFile"])
                for key in ("extraFiles", "files"):
                    if key in document:
                        values = document[key]
                        if not isinstance(values, list) or any(not isinstance(v, str) for v in values):
                            raise PortalMigrationError("图片历史版本引用列表无效")
                        ids.extend(values)
                require(ids, kind, "历史版本")
    return files


def _inventory(proof_root: Path) -> dict[str, Path]:
    if not proof_root.exists():
        return {}
    if _linked(proof_root) or not proof_root.is_dir():
        raise PortalMigrationError("图片源必须是普通目录")
    files = {}
    for path in proof_root.rglob("*"):
        if _linked(path) or not path.resolve().is_relative_to(proof_root):
            raise PortalMigrationError("图片目录不能包含符号链接、联接或越界路径")
        if path.is_file():
            relative = path.relative_to(proof_root).as_posix()
            if ":" in relative or "\\" in relative:
                raise PortalMigrationError("图片目录包含非法文件名")
            files[relative] = path
        elif not path.is_dir():
            raise PortalMigrationError("图片目录包含非普通文件")
    return files


def _copy_images(proof_root: Path, destination: Path, referenced: dict) -> dict:
    source_files = _inventory(proof_root)
    missing = referenced.keys() - source_files.keys()
    if missing:
        raise PortalMigrationError(f"缺少{len(missing)}个图片文件，迁移未发布")
    destination.mkdir()
    manifest = {}
    for relative, path in sorted(source_files.items()):
        target = destination / relative
        if not target.resolve().is_relative_to(destination.resolve()):
            raise PortalMigrationError("图片目标路径越界")
        target.parent.mkdir(parents=True, exist_ok=True)
        with path.open("rb") as source, target.open("xb") as output:
            shutil.copyfileobj(source, output)
        info = {"size": target.stat().st_size, "sha256": sha256(target)}
        expected = referenced.get(relative)
        if expected:
            if any(info[key] != expected[key] for key in ("size", "sha256")):
                raise PortalMigrationError("图片大小或SHA-256与数据库不符")
            try:
                with Image.open(target) as picture:
                    if picture.format != expected["format"] or picture.width * picture.height > 20_000_000:
                        raise PortalMigrationError("图片格式或像素范围与旧系统规范不符")
                    picture.verify()
            except (OSError, ValueError, Image.DecompressionBombError) as error:
                raise PortalMigrationError("图片真图校验失败") from error
        # Detect a source image changing during the offline migration. All
        # regular source files are copied, including unreferenced old images.
        if path.stat().st_size != info["size"] or sha256(path) != info["sha256"]:
            raise PortalMigrationError("迁移期间源图片发生变化，请停止旧 portal 后重试")
        manifest["proof-files/" + relative] = info
    if set(_inventory(proof_root)) != set(source_files):
        raise PortalMigrationError("迁移期间源图片清单发生变化，请停止旧 portal 后重试")
    return manifest


def migrate_portal_db(source_db: str | Path, destination: str | Path,
                      proof_files: str | Path | None = None) -> dict:
    source_input = Path(source_db).expanduser()
    destination_input = Path(destination).expanduser()
    proof_input = Path(proof_files).expanduser() if proof_files is not None else source_input.parent / "proof-files"
    if _linked(source_input) or not source_input.is_file():
        raise PortalMigrationError("源数据库必须是存在的普通文件")
    if _linked(destination_input) or destination_input.exists():
        raise PortalMigrationError("目标必须是不存在的新目录，不允许覆盖或复用")
    if _linked(proof_input):
        raise PortalMigrationError("图片源不能是链接目录")
    source = source_input.resolve()
    target = destination_input.resolve()
    proof_root = proof_input.resolve()
    if (target.is_relative_to(source.parent) or source.parent.is_relative_to(target)
            or target.is_relative_to(proof_root) or proof_root.is_relative_to(target)):
        raise PortalMigrationError("目标必须与源库目录和图片目录独立，不能相同或互相嵌套")
    if not target.parent.is_dir():
        raise PortalMigrationError("目标父目录必须已存在")
    fingerprint = _offline_fingerprint(source)
    source_uri = source.as_uri() + "?mode=ro&immutable=1"
    with closing(sqlite3.connect(source_uri, uri=True, isolation_level=None)) as origin:
        origin.execute("PRAGMA query_only=ON")
        origin.execute("PRAGMA trusted_schema=OFF")
        tables = _validate_baseline(origin)
        _integrity(origin)
        before_counts = _counts(origin, tables)
        references = _file_references(origin)
        if before_counts["users"] and not origin.execute(
                "SELECT 1 FROM users WHERE role='boss' AND status='approved'").fetchone():
            raise PortalMigrationError("旧库没有可用店长，请先在旧系统核实账号，迁移不会擅自提升员工")

        # Staging and the final directory share a volume. Verify the absolute
        # staging boundary before TemporaryDirectory can recursively clean it.
        with tempfile.TemporaryDirectory(prefix=".paydesk-portal-", dir=target.parent) as temporary:
            stage = Path(temporary).resolve()
            if stage.parent != target.parent or not stage.name.startswith(".paydesk-portal-"):
                raise PortalMigrationError("临时迁移目录边界异常")
            database = stage / DB_NAME
            with closing(sqlite3.connect(database, isolation_level=None)) as copied:
                origin.backup(copied)
                copied.execute("PRAGMA foreign_keys=ON")
                _validate_baseline(copied)
                _integrity(copied)
                image_manifest = _copy_images(proof_root, stage / "proof-files", references)
                # Only after the exact baseline and assets pass validation may
                # v1 be adopted. Remaining versions use the project's migrator.
                copied.execute("BEGIN IMMEDIATE")
                try:
                    copied.execute("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, "
                                   "name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at INTEGER NOT NULL)")
                    checksum = hashlib.sha256(BASELINE.read_text(encoding="utf-8").encode("utf-8")).hexdigest()
                    copied.execute("INSERT INTO schema_migrations VALUES (1,?,?,unixepoch())", (BASELINE.name, checksum))
                    copied.commit()
                except BaseException:
                    copied.rollback()
                    raise
                applied = migrate(copied)
                _integrity(copied)
                after_tables = [row[0] for row in copied.execute(
                    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
                after_counts = _counts(copied, after_tables)
                for table, count in before_counts.items():
                    if table not in {"sessions", "account_profiles", "record_admins"} and after_counts.get(table) != count:
                        raise PortalMigrationError("迁移后旧业务表行数不一致：" + table)
                if after_counts["sessions"] != 0:
                    raise PortalMigrationError("迁移后的旧会话未清空")
                # Do not ship a WAL sidecar needed to read the final database.
                copied.execute("PRAGMA wal_checkpoint(TRUNCATE)")
                copied.execute("PRAGMA journal_mode=DELETE")

            if _offline_fingerprint(source) != fingerprint:
                raise PortalMigrationError("迁移期间源数据库发生变化，请停止旧 portal 后重试")
            manifest = {
                "version": 1, "kind": "portal_offline_migration",
                "created_at": datetime.now(timezone.utc).isoformat(),
                "source_sha256": fingerprint["sha256"], "baseline_version": 1,
                "applied_versions": applied, "database": DB_NAME,
                "source_table_counts": before_counts, "target_table_counts": after_counts,
                "files": {DB_NAME: {"size": database.stat().st_size, "sha256": sha256(database)}, **image_manifest},
                "requires_relogin": True,
                "notes": ["旧账号姓名经NFKC归一化后作为登录名，原密码保留", "旧会话仅在目标库清空", "旧工资、结算、发放及历史表保留，未重新计算或自动公布"],
            }
            (stage / "migration-manifest.json").write_text(
                json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            # Both paths were resolved/checked above. Windows rename refuses an
            # existing target; the second check also gives a clear error.
            if target.exists() or _linked(target):
                raise PortalMigrationError("目标已被其他操作创建，迁移未发布")
            stage.rename(target)
    return manifest


def main(argv: list[str] | None = None) -> int:
    # PowerShell pipelines/automation must receive deterministic UTF-8 even
    # when the Windows interactive console uses a legacy code page.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure") and not stream.isatty():
            stream.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="停止旧 portal 后，将已校验旧库和图片迁移到全新独立目录；不会切换在线服务")
    parser.add_argument("--source-db", type=Path, required=True, help="已正常停止、无非空WAL/journal的旧portal数据库")
    parser.add_argument("--proof-files", type=Path, help="旧图片目录，默认源数据库旁的proof-files")
    parser.add_argument("--destination", type=Path, required=True, help="尚不存在且不嵌套源目录的目标目录")
    args = parser.parse_args(argv)
    try:
        result = migrate_portal_db(args.source_db, args.destination, args.proof_files)
    except (ValueError, OSError, sqlite3.Error) as error:
        print("迁移失败：" + str(error), file=sys.stderr)
        return 1
    print(json.dumps({"success": True, "database": str(args.destination.resolve() / DB_NAME),
                      "appliedVersions": result["applied_versions"], "sourceSha256": result["source_sha256"],
                      "fileCount": len(result["files"]), "requiresRelogin": True}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
