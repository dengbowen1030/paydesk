"""Write-only bot credentials, separate from the business database and its backups."""
import hashlib
import json
import logging
import os
import re
from uuid import uuid4

from app.core.errors import AppError
from app.core.locks import write_tx


def valid_webhook(value):
    return re.fullmatch(r"https://qyapi\.weixin\.qq\.com/cgi-bin/webhook/send\?key=[a-zA-Z0-9._~-]{1,256}", value) is not None


def _dpapi(data, *, protect):
    """Use Windows current-user protection without a shell or a plaintext temp file."""
    import ctypes
    from ctypes import wintypes

    class Blob(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("data", ctypes.c_void_p)]

    storage = ctypes.create_string_buffer(data)
    source = Blob(len(data), ctypes.addressof(storage))
    target = Blob()
    crypt = ctypes.windll.crypt32
    operation = crypt.CryptProtectData if protect else crypt.CryptUnprotectData
    if not operation(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(target)):
        raise OSError("Windows 凭据保护不可用")
    try:
        return ctypes.string_at(target.data, target.size)
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(target.data))


def _root(settings):
    # Other databases (including test fixtures in the same directory) must
    # never implicitly inherit this database's environment or bot credentials.
    scope = hashlib.sha256(str(settings.db_path.resolve()).encode("utf-8")).hexdigest()[:24]
    return settings.db_path.parent / ".wecom-keys" / scope


def store_webhook(settings, url):
    url = url.strip()
    if not valid_webhook(url):
        raise AppError("VALIDATION_ERROR", 422, "请填写完整的企业微信群机器人 Webhook 地址")
    root = _root(settings)
    identifier = uuid4().hex
    try:
        root.mkdir(mode=0o700, parents=True, exist_ok=True)
        raw = url.encode("ascii")
        payload = _dpapi(raw, protect=True) if os.name == "nt" else raw
        if os.name != "nt":
            root.chmod(0o700)
        with os.fdopen(os.open(root / identifier, os.O_WRONLY | os.O_CREAT | os.O_EXCL
                              | getattr(os, "O_BINARY", 0), 0o600), "wb") as output:
            output.write(payload)
            output.flush()
            os.fsync(output.fileno())
    except OSError:
        raise AppError("BUSINESS_CONFLICT", 409, "无法安全保存机器人凭据，请检查服务账号和数据目录权限") from None
    return identifier


def read_webhook(settings, identifier):
    if not re.fullmatch("[0-9a-f]{32}", identifier):
        return None
    path = _root(settings) / identifier
    try:
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 8192:
            return None
        if os.name != "nt" and path.stat().st_mode & 0o077:
            return None
        raw = path.read_bytes()
        value = (_dpapi(raw, protect=False) if os.name == "nt" else raw).decode("ascii")
        return value if valid_webhook(value) else None
    except (OSError, UnicodeError):
        return None


def provision_primary(settings, url):
    """Provision the first bot for a specific, inactive installation. No DB writes."""
    root = _root(settings)
    marker = root / "initial-bot"
    if marker.exists():
        raise AppError("BUSINESS_CONFLICT", 409, "初始机器人已设置，请到店长端维护")
    identifier = store_webhook(settings, url)
    if read_webhook(settings, identifier) != url.strip():
        raise AppError("BUSINESS_CONFLICT", 409, "当前服务账号无法读取新凭据")
    with marker.open("x", encoding="ascii") as output:
        output.write(identifier)
    return identifier


def initialize_primary(conn, settings):
    """One-time enrollment. Never overwrite existing routes or attach to restored DBs."""
    if settings.wecom_webhook_url:
        return
    if conn.execute("SELECT version FROM wecom_config WHERE id=1").fetchone()[0] != 0:
        return
    try:
        marker = _root(settings) / "initial-bot"
        if not marker.is_file():
            return
        identifier = marker.read_text(encoding="ascii").strip()
        if not read_webhook(settings, identifier):
            raise OSError
    except (OSError, UnicodeError):
        logging.getLogger(__name__).warning("已跳过初始企业微信机器人登记，请检查服务账号和凭据权限")
        return
    with write_tx(conn):
        if conn.execute("SELECT 1 FROM wecom_bots LIMIT 1").fetchone():
            return
        conn.execute("INSERT INTO wecom_bots(id,name,enabled,secret_ref) VALUES('bot_primary','退款与日报',1,?)",
                     (identifier,))
        conn.execute("UPDATE wecom_config SET routes_json=?,version=1 WHERE id=1",
                     (json.dumps({"refund": "bot_primary", "daily_summary": "bot_primary"}),))
