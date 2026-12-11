"""Connection factory. The caller owns and closes each connection."""
from pathlib import Path
import sqlite3
from contextlib import contextmanager

from fastapi import Request


def connect_db(path: str | Path) -> sqlite3.Connection:
    """Open an explicit-transaction connection; never create directories implicitly."""
    connection = sqlite3.connect(str(path), isolation_level=None, timeout=15)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute("PRAGMA synchronous = NORMAL")
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA busy_timeout = 15000")
    except BaseException:
        connection.close()
        raise
    return connection


@contextmanager
def request_db(request: Request):
    """Own a connection in the calling request thread, including error cleanup."""
    # Maintenance drains the whole request before activation; keep every
    # connection opened by this request on the admitted generation.
    path = getattr(request.state, "paydesk_db_path", request.app.state.settings.db_path)
    connection = connect_db(path)
    try:
        yield connection
    finally:
        connection.close()
