"""Canonical submit fingerprints and Beijing timestamps shared by M2 adapters."""
from datetime import datetime, timedelta, timezone
import hashlib
import json
import time

from pydantic import BaseModel


BEIJING = timezone(timedelta(hours=8))


def request_hash(body: BaseModel | dict, **path: str) -> str:
    normalized = body.model_dump(mode="json", by_alias=True) if isinstance(body, BaseModel) else body
    canonical = json.dumps({**path, "body": normalized}, sort_keys=True,
                           separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def epoch_ms() -> int:
    return int(time.time() * 1000)


def now_iso() -> str:
    return datetime.now(BEIJING).isoformat(timespec="seconds")
