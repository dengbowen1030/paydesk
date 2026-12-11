"""All writers and future in-process backups share this process-local lock."""
from collections.abc import Iterator
from contextlib import contextmanager
import sqlite3
import threading

write_lock = threading.RLock()


@contextmanager
def write_tx(connection: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    """Reserve the SQLite writer before checking invariants; commit or roll back.

    Callers must not commit/roll back themselves or nest transactions. Keep last
    manager/shop checks and their updates in this scope. Run only one worker.
    """
    with write_lock:
        if connection.in_transaction:
            raise RuntimeError("write_tx requires a connection without an active transaction")
        connection.execute("BEGIN IMMEDIATE")
        try:
            yield connection
            connection.commit()
        except BaseException:
            connection.rollback()
            raise
