"""Personnel contracts. All management operations require an approved manager."""
from pydantic import AwareDatetime, Field

from .common import ContractModel, Identifier, Name, Password, RateBp, Reason, Role, UserStatus, Version

SESSION_USER_EXAMPLE = {"id": "user-1", "name": "张三", "role": "employee", "status": "approved", "version": 1, "createdAt": "2026-11-30T08:00:00+08:00"}
USER_EXAMPLE = {**SESSION_USER_EXAMPLE, "rateBp": None}


class SessionUserPublic(ContractModel):
    id: Identifier
    name: Name
    role: Role = Field(description="店长或员工；全体店长权限一致且共享全部店铺。", examples=["employee"])
    status: UserStatus = Field(description="pending/rejected/disabled 登录后仅可调用 auth/me 和 auth/logout。", examples=["approved"])
    version: Version
    created_at: AwareDatetime = Field(description="创建时间，含时区偏移的 ISO8601。", examples=["2026-11-30T08:00:00+08:00"])


class UserPublic(SessionUserPublic):
    rate_bp: RateBp | None = Field(description="员工专属提成；null 继承分店/全局值。店长返回 null。", examples=[7000, None])


class UserResponse(ContractModel):
    user: UserPublic = Field(description="变更后的用户公开资料。", examples=[USER_EXAMPLE])


class UsersResponse(ContractModel):
    items: list[UserPublic] = Field(description="满足 status/role/q 筛选的用户，按创建时间与 id 稳定排序。", examples=[[USER_EXAMPLE]])


class CreateUserRequest(ContractModel):
    name: Name
    role: Role = Field(description="直接创建的角色；创建后状态为 approved。", examples=["employee"])
    initial_password: Password | None = Field(default=None, description="省略或 null 时生成随机初始密码，响应仅返回一次；显式提供时也必须满足密码长度规则。", examples=[None, "ExamplePass123"])


class CreateUserResponse(UserResponse):
    temporary_password: str | None = Field(description="仅本次响应返回随机初始密码；调用方已提供 initialPassword 时为 null。禁止持久化明文或写入审计。", examples=["RandomExample123!", None])


class UserActionRequest(ContractModel):
    version: Version
    reason: Reason | None = Field(default=None, description="审批、拒绝、停用或启用的原因。", examples=["审核通过"])


class ChangeRoleRequest(UserActionRequest):
    role: Role = Field(description="目标角色；仅已 approved 员工可提升；角色变更立即吊销全部会话。", examples=["manager"])


class ChangeRateRequest(ContractModel):
    rate_bp: RateBp | None = Field(description="员工专属提成；null 清除覆盖并恢复继承。仅适用于 employee。", examples=[7000, None])
    version: Version


class ResetPasswordResponse(ContractModel):
    temporary_password: str = Field(description="随机生成的初始密码，仅本次响应返回明文；旧会话全部即时吊销，审计不含明文。", examples=["RandomExample123!"])
