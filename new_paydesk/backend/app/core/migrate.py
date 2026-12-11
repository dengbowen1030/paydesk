"""Numbered migrations, each atomic together with its schema_migrations row.

Run on a dedicated connection before serving requests, never on the legacy
harness database. Existing unversioned portal files need an explicit baseline
adoption/validation tool in the later data-import milestone.
"""
from __future__ import annotations

import hashlib
import re
import sqlite3
import unicodedata
from collections.abc import Iterator
from pathlib import Path

from app.core.locks import write_lock, write_tx

MIGRATIONS_DIR = Path(__file__).resolve().parents[2] / "migrations"


def _normalized_name(value: str) -> str:
    """Fail migration on ambiguous/invalid names; never silently rename a user."""
    name = unicodedata.normalize("NFKC", value).strip()
    if not 2 <= len(name) <= 20 or any(character.isspace() for character in name):
        raise ValueError("Legacy name requires manual correction before migration")
    return name


def _statements(script: str) -> Iterator[str]:
    """Split complete SQLite statements without executescript's implicit commit."""
    pending = ""
    for character in script:
        pending += character
        if character == ";" and sqlite3.complete_statement(pending):
            yield pending
            pending = ""
    # A trailing comment is legal; a partial SQL statement must fail the migration.
    tail = re.sub(r"--[^\n]*|/\*.*?\*/", "", pending, flags=re.DOTALL).strip()
    if tail:
        raise ValueError("Migration SQL must end each statement with a semicolon")


def migrate(
    connection: sqlite3.Connection,
    migrations_dir: str | Path | None = None,
    target_version: int | None = None,
) -> list[int]:
    """Apply pending numeric versions and return their numbers, or [] on rerun.

    FK enforcement is suspended only while holding the process write lock, and
    outside transactions (SQLite requirement for rebuilding a referenced table).
    Every migration runs under BEGIN IMMEDIATE; foreign_key_check precedes the
    commit, and finally restores the original enforcement flag even after failure.
    Previously applied files are immutable: a changed checksum is an error.
    """
    if connection.in_transaction:
        raise ValueError("Cannot migrate inside an existing transaction")
    directory = Path(migrations_dir) if migrations_dir is not None else MIGRATIONS_DIR
    files = []
    for path in directory.glob("*.sql"):
        match = re.fullmatch(r"(\d{4})_[a-z0-9_]+\.sql", path.name)
        if match is None:
            raise ValueError(f"Invalid migration filename: {path.name}")
        files.append((int(match[1]), path))
    files.sort(key=lambda item: item[0])
    if not files or len({version for version, _ in files}) != len(files):
        raise ValueError("Migration files must exist and have unique versions")
    applied = []
    with write_lock:
        foreign_keys = connection.execute("PRAGMA foreign_keys").fetchone()[0]
        connection.execute("PRAGMA foreign_keys=OFF")
        connection.create_function("paydesk_normalize_name", 1, _normalized_name, deterministic=True)
        try:
            with write_tx(connection):
                connection.execute("""CREATE TABLE IF NOT EXISTS schema_migrations (
                    version INTEGER PRIMARY KEY, name TEXT NOT NULL,
                    checksum TEXT NOT NULL, applied_at INTEGER NOT NULL)""")
            for version, path in files:
                if target_version is not None and version > target_version:
                    continue
                script = path.read_text(encoding="utf-8")
                checksum = hashlib.sha256(script.encode("utf-8")).hexdigest()
                with write_tx(connection):
                    previous = connection.execute(
                        "SELECT checksum FROM schema_migrations WHERE version=?", (version,)
                    ).fetchone()
                    if previous is not None:
                        if previous[0] != checksum:
                            raise ValueError(f"Applied migration {version} checksum changed")
                        continue
                    for statement in _statements(script):
                        connection.execute(statement)
                    violations = connection.execute("PRAGMA foreign_key_check").fetchall()
                    if violations:
                        raise sqlite3.IntegrityError(
                            f"Migration {version} failed foreign_key_check: {violations!r}"
                        )
                    connection.execute(
                        "INSERT INTO schema_migrations VALUES (?,?,?,unixepoch())",
                        (version, path.name, checksum),
                    )
                applied.append(version)
        finally:
            connection.create_function("paydesk_normalize_name", 1, None)
            connection.execute(f"PRAGMA foreign_keys={int(foreign_keys)}")
    return applied
