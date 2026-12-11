"""Transactional setup and authentication using the locked M1 contracts."""
from fastapi import APIRouter, Depends, Request, Response

from app.core.errors import AppError, ERROR_RESPONSES
from app.core.db import request_db
from app.core.locks import write_lock, write_tx
from app.core.audit import record_audit
from app.core.security import (
    DUMMY_HASH, check_setup_token, clear_session_cookie, client_ip,
    enforce_rate_limit, hash_password, issue_preauth, issue_session,
    now_seconds, record_failed_attempt, require_session, revalidate_session, revoke_sessions,
    session_user_public, set_session_cookie, user_public, verify_password,
)
from uuid import uuid4
from app.schemas.auth import AuthResponse, ChangePasswordRequest, LoginRequest, RegisterRequest, RegisterResponse, SetupManagerRequest, SetupStatusResponse
from app.schemas.common import SuccessResponse
from .dependencies import APPROVED_DESCRIPTION, COOKIE_HEADERS, PREAUTH_DESCRIPTION, csrf_contract, preauth_contract, session_contract

router = APIRouter(tags=["认证"], responses=ERROR_RESPONSES)
public_write = [Depends(preauth_contract), Depends(csrf_contract)]
session_write = [Depends(session_contract), Depends(csrf_contract)]


@router.get("/setup/status", response_model=SetupStatusResponse, summary="查询初始化状态并引导匿名 CSRF", description="公开接口；initialized 按是否存在任何用户判断。prod 必须提供初始化令牌。" + PREAUTH_DESCRIPTION,
            responses={200: {"headers": {
                "X-CSRF-Token": {"description": "匿名 CSRF token，在 setup/register/login 请求头中原样提交。", "schema": {"type": "string"}},
                "Set-Cookie": {"description": "paydesk_preauth；HttpOnly; SameSite=Lax; Path=/api；prod 强制 Secure；不设置 Domain。", "schema": {"type": "string"}},
                "Cache-Control": {"description": "禁止缓存匿名凭据。", "schema": {"type": "string", "const": "no-store"}},
            }}})
def setup_status(request: Request, response: Response) -> SetupStatusResponse:
    with request_db(request) as connection:
        initialized = connection.execute("SELECT EXISTS(SELECT 1 FROM users)").fetchone()[0]
    issue_preauth(request, response)
    return {"initialized": bool(initialized), "setupTokenRequired": request.app.state.settings.env == "prod"}


@router.post("/setup/manager", response_model=AuthResponse, status_code=201, dependencies=public_write, summary="初始化首位店长", responses={201: {"headers": COOKIE_HEADERS}},
             description="仅无任何用户时可用。write_lock + BEGIN IMMEDIATE 内判断并写入；已初始化返回 409 SETUP_ALREADY_DONE。prod 必须携带与 PAYDESK_SETUP_TOKEN 常量时间比较相同的 setupToken，否则 403 SETUP_TOKEN_INVALID；dev 可省略。创建 approved manager 并签发会话。" + PREAUTH_DESCRIPTION)
def setup_manager(body: SetupManagerRequest, request: Request, response: Response) -> AuthResponse:
    with request_db(request) as connection:
        user, tokens = initialize_manager(connection, request.app.state.settings, body, ip=client_ip(request), with_session=True)
    set_session_cookie(response, tokens, request.app.state.settings)
    return {"user": session_user_public(user), "csrfToken": tokens.csrf_token}


def initialize_manager(connection, settings, body, *, ip="local-cli", with_session=False):
    """Single bootstrap invariant shared by HTTP and the local interactive CLI."""
    if connection.execute("SELECT EXISTS(SELECT 1 FROM users)").fetchone()[0]:
        raise AppError("SETUP_ALREADY_DONE", 409, "系统已经初始化")
    check_setup_token(settings, body.setup_token)
    password_hash = hash_password(body.password)
    with write_lock, write_tx(connection):
        if connection.execute("SELECT EXISTS(SELECT 1 FROM users)").fetchone()[0]:
            raise AppError("SETUP_ALREADY_DONE", 409, "系统已经初始化")
        check_setup_token(settings, body.setup_token)
        user = _insert_user(connection, body.name, password_hash, role="manager", status="approved")
        tokens = issue_session(connection, user["id"]) if with_session else None
        record_audit(connection, actor_id=user["id"], action="setup.manager", target_type="user",
                     target_id=user["id"], after=user_public(user), ip=ip)
    return user, tokens



@router.post("/auth/register", response_model=RegisterResponse, status_code=201, dependencies=public_write, summary="员工自助注册", description="仅姓名与密码；姓名 NFKC + strip 后唯一，重复返回 409 USERNAME_TAKEN。服务端固定 employee/pending，不接受角色或状态提权字段。" + PREAUTH_DESCRIPTION)
def register(body: RegisterRequest, request: Request) -> RegisterResponse:
    ip = client_ip(request)
    with request_db(request) as connection:
        # Avoid expensive hashing for requests already known to be ineligible.
        # These reads are advisory; all invariants are checked again atomically.
        if not connection.execute("SELECT EXISTS(SELECT 1 FROM users)").fetchone()[0]:
            raise AppError("FORBIDDEN", 403, "系统尚未初始化，请先创建首位店长")
        enforce_rate_limit(connection, operation="register", ip=ip, name=ip)
        password_hash = hash_password(body.password)
        conflict = None
        with write_lock, write_tx(connection):
            if not connection.execute("SELECT EXISTS(SELECT 1 FROM users)").fetchone()[0]:
                raise AppError("FORBIDDEN", 403, "系统尚未初始化，请先创建首位店长")
            enforce_rate_limit(connection, operation="register", ip=ip, name=ip)
            record_failed_attempt(connection, operation="register", ip=ip, name=ip)
            try:
                user = _insert_user(connection, body.name, password_hash, role="employee", status="pending")
            except AppError as error:
                if error.code != "USERNAME_TAKEN":
                    raise
                conflict = error
            else:
                record_audit(connection, actor_id=user["id"], action="auth.register", target_type="user",
                             target_id=user["id"], after=user_public(user), ip=ip)
    # Duplicate names also consume the registration budget; commit before error.
    if conflict is not None:
        raise conflict
    return {"user": session_user_public(user)}


@router.post("/auth/login", response_model=AuthResponse, dependencies=public_write, summary="姓名密码登录", responses={200: {"headers": COOKIE_HEADERS}},
             description="每个客户端 IP 在 5 分钟内最多尝试 5 次，超限 429 RATE_LIMITED 并带 Retry-After。仅直连地址为 127.0.0.1 时采信 X-Real-IP。用户不存在或密码错误统一返回 401 INVALID_CREDENTIALS，提示「姓名或密码错误」。非 approved 账号也可获得会话，但仅可调用 GET /auth/me、POST /auth/logout。" + PREAUTH_DESCRIPTION)
def login(body: LoginRequest, request: Request, response: Response) -> AuthResponse:
    ip = client_ip(request)
    with request_db(request) as connection:
        with write_lock, write_tx(connection):
            enforce_rate_limit(connection, operation="login", ip=ip, name=body.name)
            user = connection.execute("SELECT * FROM users WHERE username=?", (body.name,)).fetchone()
            verified = verify_password(body.password, user["password_hash"] if user else DUMMY_HASH)
            if not verified or user is None:
                record_failed_attempt(connection, operation="login", ip=ip, name=body.name)
                record_audit(connection, actor_id=user["id"] if user else None, action="auth.login_failed",
                             target_type="user", target_id=user["id"] if user else "unknown", ip=ip)
                tokens = None
            else:
                tokens = issue_session(connection, user["id"])
                record_audit(connection, actor_id=user["id"], action="auth.login", target_type="user",
                             target_id=user["id"], after=user_public(user), ip=ip)
    # Failed attempts must commit before raising the public error.
    if tokens is None:
        raise AppError("INVALID_CREDENTIALS", 401, "姓名或密码错误")
    set_session_cookie(response, tokens, request.app.state.settings)
    return {"user": session_user_public(user), "csrfToken": tokens.csrf_token}


@router.post("/auth/logout", response_model=SuccessResponse, dependencies=session_write, summary="退出当前会话", responses={200: {"headers": COOKIE_HEADERS}}, description="任意状态登录用户可用；吊销当前会话并清除同 Path=/api 的会话 Cookie。其他设备会话不受本次退出影响。")
def logout(request: Request, response: Response) -> SuccessResponse:
    user = require_session(request, approved=False)
    with request_db(request) as connection:
        with write_lock, write_tx(connection):
            user = revalidate_session(request, connection, approved=False)
            connection.execute("DELETE FROM sessions WHERE token_hash=?", (user["token_hash"],))
            record_audit(connection, actor_id=user["id"], action="auth.logout", target_type="user", target_id=user["id"], ip=client_ip(request))
    clear_session_cookie(response, request.app.state.settings)
    return {"success": True}


@router.get("/auth/me", response_model=AuthResponse, dependencies=[Depends(session_contract)], summary="读取本人身份与 CSRF", description="任意状态登录用户可用；会话被吊销/过期立即返回 401 AUTH_REQUIRED。该接口与 logout 是非 approved 登录账号唯一可调用的认证后接口。")
def me(request: Request, response: Response) -> AuthResponse:
    user = require_session(request, approved=False)
    response.headers["Cache-Control"] = "no-store"
    return {"user": session_user_public(user), "csrfToken": user["csrf"]}


@router.post("/auth/password", response_model=AuthResponse, dependencies=session_write, summary="本人修改密码并换发会话", responses={200: {"headers": COOKIE_HEADERS}},
             description=APPROVED_DESCRIPTION + "本人旧密码校验，5 次/5 分钟限流，超限带 Retry-After。仅直连 127.0.0.1 时采信 X-Real-IP；密码错误使用「姓名或密码错误」。成功后在同一写事务内修改密码、吊销全部旧会话并签发新会话，返回新 csrfToken 和 Set-Cookie，记录不含秘密的审计。")
def password(body: ChangePasswordRequest, request: Request, response: Response) -> AuthResponse:
    actor = require_session(request)
    ip = client_ip(request)
    with request_db(request) as connection:
        enforce_rate_limit(connection, operation="password", ip=ip, name=actor["id"])
        password_hash = hash_password(body.new_password)
        with write_lock, write_tx(connection):
            actor = revalidate_session(request, connection)
            enforce_rate_limit(connection, operation="password", ip=ip, name=actor["id"])
            user = connection.execute("SELECT * FROM users WHERE id=?", (actor["id"],)).fetchone()
            if not verify_password(body.old_password, user["password_hash"]):
                record_failed_attempt(connection, operation="password", ip=ip, name=user["id"])
                record_audit(connection, actor_id=user["id"], action="auth.password_failed", target_type="user", target_id=user["id"], ip=ip)
                tokens = None
            else:
                before = user_public(user)
                connection.execute("UPDATE users SET password_hash=?,version=version+1 WHERE id=?", (password_hash, user["id"]))
                revoke_sessions(connection, user["id"])
                tokens = issue_session(connection, user["id"])
                user = connection.execute("SELECT * FROM users WHERE id=?", (user["id"],)).fetchone()
                record_audit(connection, actor_id=user["id"], action="auth.password", target_type="user", target_id=user["id"], before=before, after=user_public(user), ip=ip)
    if tokens is None:
        raise AppError("INVALID_CREDENTIALS", 401, "姓名或密码错误")
    set_session_cookie(response, tokens, request.app.state.settings)
    return {"user": session_user_public(user), "csrfToken": tokens.csrf_token}


def _insert_user(connection, name: str, password_hash: str, *, role: str, status: str):
    if connection.execute("SELECT 1 FROM users WHERE username=?", (name,)).fetchone():
        raise AppError("USERNAME_TAKEN", 409, "姓名已被使用，请添加后缀")
    identifier = uuid4().hex
    connection.execute("""INSERT INTO users(id,username,name,password_hash,role,status,created_at,rate_bp,version)
                       VALUES (?,?,?,?,?,?,?,NULL,1)""", (identifier, name, name, password_hash, role, status, now_seconds()))
    return connection.execute("SELECT * FROM users WHERE id=?", (identifier,)).fetchone()
