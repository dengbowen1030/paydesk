"""Password, session, CSRF and persisted brute-force protection primitives."""
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import hmac
import ipaddress
import secrets
import sqlite3
import string
import time

from fastapi import Request, Response

from app.core.config import Settings
from app.core.db import request_db
from app.core.errors import AppError

ITERATIONS = 600_000
SESSION_SECONDS = 12 * 60 * 60
PREAUTH_SECONDS = 15 * 60
DUMMY_HASH = "pbkdf2_sha256$600000$" + "00" * 16 + "$" + "00" * 32


def now_seconds() -> int:
    return int(time.time())


@dataclass(frozen=True, repr=False)
class SessionTokens:
    token: str
    csrf_token: str
    expires_at: int


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, encoded_hash: str) -> bool:
    try:
        if ":" in encoded_hash and "$" not in encoded_hash:
            salt_hex, digest_hex = encoded_hash.split(":")
            iterations = ITERATIONS
        else:
            algorithm, count, salt_hex, digest_hex = encoded_hash.split("$")
            if algorithm != "pbkdf2_sha256":
                return False
            iterations = int(count)
            if not ITERATIONS <= iterations <= 2_000_000:
                return False
        salt, expected = bytes.fromhex(salt_hex), bytes.fromhex(digest_hex)
        if len(salt) != 16 or len(expected) != 32:
            return False
    except (ValueError, TypeError, AttributeError):
        return False
    actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, iterations)
    return hmac.compare_digest(actual, expected)


def issue_session(connection: sqlite3.Connection, user_id: str) -> SessionTokens:
    tokens = SessionTokens(secrets.token_urlsafe(32), secrets.token_urlsafe(24), now_seconds() + SESSION_SECONDS)
    connection.execute("DELETE FROM sessions WHERE expires_at<=?", (now_seconds(),))
    connection.execute("INSERT INTO sessions(token_hash,user_id,csrf,expires_at) VALUES (?,?,?,?)",
                       (hashlib.sha256(tokens.token.encode()).hexdigest(), user_id, tokens.csrf_token, tokens.expires_at))
    return tokens


def revoke_sessions(connection: sqlite3.Connection, user_id: str) -> None:
    connection.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))


def set_session_cookie(response: Response, tokens: SessionTokens, settings: Settings) -> None:
    response.set_cookie("paydesk_session", tokens.token, max_age=SESSION_SECONDS,
                        httponly=True, secure=settings.env == "prod", samesite="lax", path="/api")
    response.headers["Cache-Control"] = "no-store"


def clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie("paydesk_session", path="/api", secure=settings.env == "prod", httponly=True, samesite="lax")
    response.headers["Cache-Control"] = "no-store"


def session_user_public(row: sqlite3.Row) -> dict:
    return {"id": row["id"], "name": row["name"], "role": row["role"], "status": row["status"],
            "version": row["version"],
            "createdAt": datetime.fromtimestamp(row["created_at"], timezone.utc).isoformat()}


def user_public(row: sqlite3.Row) -> dict:
    return {**session_user_public(row), "rateBp": row["rate_bp"]}


def require_session(request: Request, *, approved: bool = True, manager: bool = False) -> sqlite3.Row:
    # Reuse the initial request snapshot; writers revalidate it inside their
    # transaction so a concurrent revocation cannot authorize a later write.
    row = getattr(request.state, "auth_session", None)
    if row is None:
        token = request.cookies.get("paydesk_session", "")
        with request_db(request) as connection:
            row = connection.execute("""SELECT u.*,s.csrf,s.expires_at,s.token_hash FROM sessions s
                JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?""",
                (hashlib.sha256(token.encode()).hexdigest(), now_seconds())).fetchone()
        if row is None:
            raise AppError("AUTH_REQUIRED", 401, "请先登录")
        request.state.auth_session = row
    if approved and row["status"] != "approved":
        raise AppError("ACCOUNT_NOT_APPROVED", 403, "账号尚未审核通过或已停用")
    if manager and row["role"] != "manager":
        raise AppError("FORBIDDEN", 403, "仅店长可执行此操作")
    return row


def revalidate_session(request: Request, connection: sqlite3.Connection, *,
                       approved: bool = True, manager: bool = False) -> sqlite3.Row:
    """Recheck authorization using the caller's locked write transaction."""
    snapshot = getattr(request.state, "auth_session", None)
    token_hash = snapshot["token_hash"] if snapshot is not None else hashlib.sha256(
        request.cookies.get("paydesk_session", "").encode()
    ).hexdigest()
    row = connection.execute("""SELECT u.*,s.csrf,s.expires_at,s.token_hash FROM sessions s
        JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?""",
        (token_hash, now_seconds())).fetchone()
    if row is None:
        raise AppError("AUTH_REQUIRED", 401, "请先登录")
    if approved and row["status"] != "approved":
        raise AppError("ACCOUNT_NOT_APPROVED", 403, "账号尚未审核通过或已停用")
    if manager and row["role"] != "manager":
        raise AppError("FORBIDDEN", 403, "仅店长可执行此操作")
    request.state.auth_session = row
    return row


def check_csrf(request: Request, expected_token: str) -> None:
    supplied = request.headers.get("X-CSRF-Token", "")
    if not supplied or not hmac.compare_digest(supplied.encode(), expected_token.encode()):
        raise AppError("CSRF_INVALID", 403, "安全凭证无效，请刷新后重试")


def issue_preauth(request: Request, response: Response) -> None:
    token = secrets.token_urlsafe(24)
    payload = f"{token}.{now_seconds() + PREAUTH_SECONDS}"
    signature = hmac.new(request.app.state.signing_key, payload.encode(), hashlib.sha256).hexdigest()
    response.set_cookie("paydesk_preauth", f"{payload}.{signature}", max_age=PREAUTH_SECONDS,
                        path="/api", httponly=True, secure=request.app.state.settings.env == "prod", samesite="lax")
    response.headers["X-CSRF-Token"] = token
    response.headers["Cache-Control"] = "no-store"


def require_preauth(request: Request) -> None:
    try:
        token, expiry, signature = request.cookies.get("paydesk_preauth", "").split(".")
        payload = f"{token}.{expiry}"
        expected = hmac.new(request.app.state.signing_key, payload.encode(), hashlib.sha256).hexdigest()
        valid = hmac.compare_digest(signature.encode(), expected.encode()) and int(expiry) > now_seconds()
    except (ValueError, TypeError):
        valid = False
    if not valid:
        raise AppError("CSRF_INVALID", 403, "安全凭证无效，请刷新后重试")
    check_csrf(request, token)


def check_setup_token(settings: Settings, provided_token: str | None) -> None:
    if settings.env == "prod":
        configured = settings.setup_token.get_secret_value() if settings.setup_token else ""
        if not configured or not provided_token or not hmac.compare_digest(configured.encode(), provided_token.encode()):
            raise AppError("SETUP_TOKEN_INVALID", 403, "初始化令牌无效")


def client_ip(request: Request) -> str:
    peer = request.client.host if request.client else "unknown"
    if peer in {"127.0.0.1", "::1"}:
        values = {value.strip() for value in request.headers.getlist("X-Real-IP")}
        if len(values) == 1:
            value = values.pop()
            try:
                if "%" not in value:
                    return str(ipaddress.ip_address(value))
            except ValueError:
                pass
    return peer


def enforce_rate_limit(connection: sqlite3.Connection, *, operation: str, ip: str, name: str) -> None:
    """Check budgets; the authoritative check belongs in the write transaction.

    Successful authentication never deletes failures. Namespaced identities
    separate login, registration and password changes. Registration counts all
    attempts; password changes also have a per-user bucket.
    """
    now = now_seconds()
    if operation == "login":
        rows = connection.execute("SELECT created_at FROM login_attempts WHERE ip=? AND username LIKE 'login:%' AND created_at>? ORDER BY created_at", (ip, now - 300)).fetchall()
        windows = [rows]
    elif operation == "register":
        windows = [connection.execute(
            "SELECT created_at FROM login_attempts WHERE username=? AND created_at>? ORDER BY created_at",
            (f"register:{ip}", now - 300),
        ).fetchall()]
    else:
        identity = f"password:{name}"
        windows = [
            connection.execute("SELECT created_at FROM login_attempts WHERE username=? AND created_at>? ORDER BY created_at", (identity, now - 300)).fetchall(),
            connection.execute("SELECT created_at FROM login_attempts WHERE ip=? AND username LIKE 'password:%' AND created_at>? ORDER BY created_at", (ip, now - 300)).fetchall(),
        ]
    retry = max((rows[-5]["created_at"] + 300 - now for rows in windows if len(rows) >= 5), default=0)
    if retry > 0:
        raise AppError("RATE_LIMITED", 429, "尝试过于频繁，请稍后重试", {"retryAfter": retry})


def record_failed_attempt(connection: sqlite3.Connection, *, operation: str, ip: str, name: str) -> None:
    # Registration consumes its budget on success as well as name conflicts.
    connection.execute("DELETE FROM login_attempts WHERE created_at<=?", (now_seconds() - 300,))
    connection.execute("INSERT INTO login_attempts(username,ip,created_at) VALUES (?,?,?)", (f"{operation}:{name}", ip, now_seconds()))


def generate_temporary_password() -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%&*-_"
    return "".join(secrets.choice(alphabet) for _ in range(20))
