"""Manager personnel endpoints, including concurrency and revocation semantics."""
from typing import Annotated
import sqlite3
import time
import unicodedata
from uuid import uuid4

from fastapi import APIRouter, Depends, Query, Request, Response

from app.core.audit import record_audit
from app.core.db import request_db
from app.core.errors import AppError, ERROR_RESPONSES
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, generate_temporary_password, hash_password, require_session, revalidate_session, revoke_sessions, user_public
from app.schemas.common import Role, UserStatus
from app.schemas.users import ChangeRateRequest, ChangeRoleRequest, CreateUserRequest, CreateUserResponse, ResetPasswordResponse, UserActionRequest, UserResponse, UsersResponse
from .dependencies import EntityId, LAST_MANAGER_DESCRIPTION, MANAGER_DESCRIPTION, SESSION_REVOKE_DESCRIPTION, csrf_contract, session_contract

router = APIRouter(tags=["人员"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])
write = [Depends(csrf_contract)]


def _target(connection: sqlite3.Connection, identifier: str) -> sqlite3.Row:
    row = connection.execute("SELECT * FROM users WHERE id=?", (identifier,)).fetchone()
    if row is None:
        raise AppError("NOT_FOUND", 404, "用户不存在")
    return row


def _check_version(row: sqlite3.Row, version: int) -> None:
    if row["version"] != version:
        raise AppError("VERSION_CONFLICT", 409, "数据已更新，请刷新后重试")


def _protect_last_manager(connection: sqlite3.Connection, target: sqlite3.Row) -> None:
    if target["role"] == "manager" and target["status"] == "approved":
        remaining = connection.execute(
            "SELECT COUNT(*) FROM users WHERE role='manager' AND status='approved' AND id<>?",
            (target["id"],),
        ).fetchone()[0]
        if remaining == 0:
            raise AppError("LAST_MANAGER_PROTECTED", 409, "至少保留一名在职店长")


def _audit_user(connection, request, actor, action, before, after, reason=None):
    record_audit(
        connection, actor_id=actor["id"], action=action, target_type="user",
        target_id=after["id"], reason=reason,
        before=user_public(before) if before is not None else None,
        after=user_public(after), ip=client_ip(request),
    )


def _change_status(request: Request, identifier: str, body: UserActionRequest,
                   action: str, target_status: str, allowed: set[str]) -> UserResponse:
    actor = require_session(request, manager=True)
    with request_db(request) as connection:
        with write_lock, write_tx(connection):
            actor = revalidate_session(request, connection, manager=True)
            before = _target(connection, identifier)
            _check_version(before, body.version)
            if target_status in {"disabled", "rejected"}:
                _protect_last_manager(connection, before)
            if before["status"] not in allowed:
                raise AppError("VALIDATION_ERROR", 422, "当前账号状态不支持此操作")
            connection.execute(
                "UPDATE users SET status=?,version=version+1 WHERE id=?",
                (target_status, identifier),
            )
            if target_status == "disabled":
                revoke_sessions(connection, identifier)
            after = _target(connection, identifier)
            _audit_user(connection, request, actor, action, before, after, body.reason)
            return UserResponse(user=user_public(after))


@router.get("/users", response_model=UsersResponse, summary="筛选人员", description=MANAGER_DESCRIPTION + "各筛选条件取交集，q 对 NFKC + strip 后姓名做包含匹配。")
def users(request: Request, status: Annotated[UserStatus | None, Query(description="账号状态。", examples=["pending"])] = None,
          role: Annotated[Role | None, Query(description="角色。", examples=["employee"])] = None,
          q: Annotated[str | None, Query(max_length=20, description="姓名关键词。", examples=["张"])] = None) -> UsersResponse:
    require_session(request, manager=True)
    clauses = []
    parameters = []
    if status is not None:
        clauses.append("status=?")
        parameters.append(status.value)
    if role is not None:
        clauses.append("role=?")
        parameters.append(role.value)
    if q is not None:
        clauses.append("instr(name,?)>0")
        parameters.append(unicodedata.normalize("NFKC", q).strip())
    query = "SELECT * FROM users"
    if clauses:
        query += " WHERE " + " AND ".join(clauses)
    query += " ORDER BY created_at ASC,id ASC"
    with request_db(request) as connection:
        return UsersResponse(items=[user_public(row) for row in connection.execute(query, parameters)])


@router.post("/users", response_model=CreateUserResponse, status_code=201, dependencies=write, summary="直接创建已批准账号", description=MANAGER_DESCRIPTION + "状态直接 approved。未给 initialPassword 时随机生成且仅响应一次明文；响应禁止缓存，审计不含密码。姓名归一化后唯一。", responses={201: {"headers": {"Cache-Control": {"description": "禁止缓存初始密码。", "schema": {"type": "string", "const": "no-store"}}}}})
def create_user(body: CreateUserRequest, request: Request, response: Response) -> CreateUserResponse:
    actor = require_session(request, manager=True)
    temporary = generate_temporary_password() if body.initial_password is None else None
    password_hash = hash_password(body.initial_password if temporary is None else temporary)
    identifier = uuid4().hex
    with request_db(request) as connection:
        with write_lock, write_tx(connection):
            actor = revalidate_session(request, connection, manager=True)
            if connection.execute("SELECT 1 FROM users WHERE username=?", (body.name,)).fetchone():
                raise AppError("USERNAME_TAKEN", 409, "姓名已被使用，请添加后缀")
            connection.execute(
                "INSERT INTO users (id,username,name,password_hash,role,status,created_at,rate_bp,version) "
                "VALUES (?,?,?,?,?,'approved',?,NULL,1)",
                (identifier, body.name, body.name, password_hash, body.role.value, int(time.time())),
            )
            after = _target(connection, identifier)
            _audit_user(connection, request, actor, "user.create", None, after)
            result = CreateUserResponse(user=user_public(after), temporaryPassword=temporary)
    response.headers["Cache-Control"] = "no-store"
    return result


@router.post("/users/{id}/approve", response_model=UserResponse, dependencies=write, summary="批准员工", description=MANAGER_DESCRIPTION + "pending/rejected → approved；写事务校验 version 并递增、写审计。")
def approve_user(id: EntityId, body: UserActionRequest, request: Request) -> UserResponse:
    return _change_status(request, id, body, "user.approve", "approved", {"pending", "rejected"})


@router.post("/users/{id}/reject", response_model=UserResponse, dependencies=write, summary="拒绝员工注册", description=MANAGER_DESCRIPTION + "pending → rejected；写事务校验 version 并递增、写审计。" + LAST_MANAGER_DESCRIPTION)
def reject_user(id: EntityId, body: UserActionRequest, request: Request) -> UserResponse:
    return _change_status(request, id, body, "user.reject", "rejected", {"pending"})


@router.post("/users/{id}/disable", response_model=UserResponse, dependencies=write, summary="停用账号", description=MANAGER_DESCRIPTION + "保留历史关联，禁止物理删除。" + LAST_MANAGER_DESCRIPTION + SESSION_REVOKE_DESCRIPTION)
def disable_user(id: EntityId, body: UserActionRequest, request: Request) -> UserResponse:
    return _change_status(request, id, body, "user.disable", "disabled", {"approved", "pending", "rejected"})


@router.post("/users/{id}/enable", response_model=UserResponse, dependencies=write, summary="恢复账号", description=MANAGER_DESCRIPTION + "disabled → approved；校验并递增 version，写审计。已经吊销的会话不会恢复。")
def enable_user(id: EntityId, body: UserActionRequest, request: Request) -> UserResponse:
    return _change_status(request, id, body, "user.enable", "approved", {"disabled"})


@router.patch("/users/{id}/role", response_model=UserResponse, dependencies=write, summary="变更角色", description=MANAGER_DESCRIPTION + "仅 manager/employee；员工必须 approved 才可提升店长。校验并递增 version。" + LAST_MANAGER_DESCRIPTION + SESSION_REVOKE_DESCRIPTION)
def change_role(id: EntityId, body: ChangeRoleRequest, request: Request) -> UserResponse:
    actor = require_session(request, manager=True)
    with request_db(request) as connection:
        with write_lock, write_tx(connection):
            actor = revalidate_session(request, connection, manager=True)
            before = _target(connection, id)
            _check_version(before, body.version)
            if before["role"] == "manager" and body.role == Role.EMPLOYEE:
                _protect_last_manager(connection, before)
            if before["role"] == "employee" and body.role == Role.MANAGER and before["status"] != "approved":
                raise AppError("VALIDATION_ERROR", 422, "仅已通过审核的员工可提升为店长")
            rate = before["rate_bp"] if before["role"] == body.role.value == "employee" else None
            connection.execute(
                "UPDATE users SET role=?,rate_bp=?,version=version+1 WHERE id=?",
                (body.role.value, rate, id),
            )
            revoke_sessions(connection, id)
            after = _target(connection, id)
            _audit_user(connection, request, actor, "user.role", before, after, body.reason)
            return UserResponse(user=user_public(after))


@router.patch("/users/{id}/rate", response_model=UserResponse, dependencies=write, summary="修改员工专属提成", description=MANAGER_DESCRIPTION + "仅员工可设专属提成；rateBp 为 0~10000 整数基点，null 恢复继承。校验并递增 version，写审计；不修改历史工资快照。")
def change_rate(id: EntityId, body: ChangeRateRequest, request: Request) -> UserResponse:
    actor = require_session(request, manager=True)
    with request_db(request) as connection:
        with write_lock, write_tx(connection):
            actor = revalidate_session(request, connection, manager=True)
            before = _target(connection, id)
            _check_version(before, body.version)
            if before["role"] == "manager" and body.rate_bp is not None:
                raise AppError("VALIDATION_ERROR", 422, "店长不可设置员工专属提成")
            connection.execute("UPDATE users SET rate_bp=?,version=version+1 WHERE id=?", (body.rate_bp, id))
            after = _target(connection, id)
            _audit_user(connection, request, actor, "user.rate", before, after)
            return UserResponse(user=user_public(after))


@router.post("/users/{id}/reset-password", response_model=ResetPasswordResponse, dependencies=write, summary="店长重置任意员工或店长密码", description=MANAGER_DESCRIPTION + "安全随机生成初始密码，只保存哈希；仅本响应返回 temporaryPassword 明文，后续接口不可查询。" + SESSION_REVOKE_DESCRIPTION, responses={200: {"headers": {"Cache-Control": {"description": "禁止缓存临时密码。", "schema": {"type": "string", "const": "no-store"}}}}})
def reset_password(id: EntityId, request: Request, response: Response) -> ResetPasswordResponse:
    actor = require_session(request, manager=True)
    temporary = generate_temporary_password()
    password_hash = hash_password(temporary)
    with request_db(request) as connection:
        with write_lock, write_tx(connection):
            actor = revalidate_session(request, connection, manager=True)
            before = _target(connection, id)
            connection.execute(
                "UPDATE users SET password_hash=?,version=version+1 WHERE id=?", (password_hash, id),
            )
            revoke_sessions(connection, id)
            after = _target(connection, id)
            _audit_user(connection, request, actor, "user.reset_password", before, after)
    response.headers["Cache-Control"] = "no-store"
    return ResetPasswordResponse(temporaryPassword=temporary)
