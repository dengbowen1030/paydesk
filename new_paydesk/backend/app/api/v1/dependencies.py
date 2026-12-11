"""Authentication and CSRF enforcement with the locked transport metadata."""
from typing import Annotated

from fastapi import Header, Path, Request, Security
from fastapi.security import APIKeyCookie

from app.core.errors import AppError
from app.core.security import check_csrf, require_preauth, require_session

SESSION_COOKIE_DESCRIPTION = (
    "登录会话 Cookie paydesk_session；HttpOnly; SameSite=Lax; Path=/api；"
    "PAYDESK_ENV=prod 强制 Secure，不可被配置关闭；不设置 Domain。所有业务接口已实施会话鉴权。"
)
PREAUTH_DESCRIPTION = (
    "先 GET /setup/status 获取响应头 X-CSRF-Token 与 HttpOnly 的 paydesk_preauth Cookie；"
    "公开写请求携带该 Cookie 与同值 X-CSRF-Token。匿名 token 为短时签名 token，"
    "单 worker 启动生成随机签名密钥，重启后失效。"
)
APPROVED_DESCRIPTION = "仅 approved 账号可访问；其他状态返回 403 ACCOUNT_NOT_APPROVED。"
MANAGER_DESCRIPTION = "仅 approved manager 可访问，employee 返回 403 FORBIDDEN；其他状态返回 403 ACCOUNT_NOT_APPROVED。"
EMPLOYEE_DESCRIPTION = "仅 approved employee 可访问，manager 返回 403 FORBIDDEN；其他状态返回 403 ACCOUNT_NOT_APPROVED。"
LAST_MANAGER_DESCRIPTION = (
    "禁止停用、拒绝或降级最后一名 approved 店长，返回 409 LAST_MANAGER_PROTECTED；"
    "计数判断与变更必须同处 write_lock + BEGIN IMMEDIATE 写事务，防止并发互相停用/降级。"
)
SESSION_REVOKE_DESCRIPTION = "停用、角色变更或重置密码后立即吊销该用户全部会话；变更与吊销及审计在同一写事务。"
COOKIE_HEADERS = {
    "Set-Cookie": {"description": SESSION_COOKIE_DESCRIPTION, "schema": {"type": "string", "examples": ["paydesk_session=<opaque>; HttpOnly; Secure; SameSite=Lax; Path=/api"]}},
    "Cache-Control": {"description": "认证和密码响应禁止缓存。", "schema": {"type": "string", "const": "no-store"}},
}

session_scheme = APIKeyCookie(name="paydesk_session", scheme_name="PayDeskSession", description=SESSION_COOKIE_DESCRIPTION, auto_error=False)
preauth_scheme = APIKeyCookie(name="paydesk_preauth", scheme_name="PayDeskPreauth", description=PREAUTH_DESCRIPTION, auto_error=False)
EntityId = Annotated[str, Path(min_length=1, max_length=128, description="用户、店铺、排班、抢班计划或退换班申请的稳定标识。", examples=["user-1"])]


def session_contract(request: Request, cookie: Annotated[str | None, Security(session_scheme)] = None) -> None:
    user = require_session(request, approved=request.url.path not in {"/api/v1/auth/me", "/api/v1/auth/logout"})
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        check_csrf(request, user["csrf"])


def preauth_contract(request: Request, cookie: Annotated[str | None, Security(preauth_scheme)] = None) -> None:
    require_preauth(request)


def csrf_contract(token: Annotated[str, Header(alias="X-CSRF-Token", min_length=1, description="所有写接口必填；登录前与匿名 Cookie 绑定，登录后与会话绑定，以常量时间比较，无效返回 403 CSRF_INVALID。", examples=["example-csrf-token"])]) -> None:
    """Header contract; earlier authentication dependency checks the bound value."""


def request_id_contract(request_id: Annotated[str, Header(
    alias="X-Request-Id", min_length=16, max_length=128, pattern=r"^[\x21-\x7E]+$",
    description=(
        "逻辑提交幂等键，16~128 个可见 ASCII 字符；UUID 或 req-...。"
        "网络超时/5xx 重试复用原值，仅成功或明确业务拒绝后修改表单才换新编号。"
        "同用户同号同端点同内容重放首次响应，异端点或异内容返回 409 VERSION_CONFLICT。"
        "只通过请求头传递，JSON Body 不含 requestId。"
    ), examples=["req-20261130-0001"],
)]) -> str:
    """Return the validated intent unchanged for replay/remember in M2-R2."""
    return request_id


def manager_contract(request: Request) -> None:
    """Enforce the role before validating the mutation body."""
    require_session(request, manager=True)


def employee_contract(request: Request) -> None:
    """Managers may inspect shift changes but cannot perform employee actions."""
    if require_session(request)["role"] != "employee":
        raise AppError("FORBIDDEN", 403, "仅员工可执行此操作")
