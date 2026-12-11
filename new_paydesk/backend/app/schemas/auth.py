"""Name/password authentication and first-manager setup contracts."""
from typing import Self

from pydantic import Field, model_validator

from .common import ContractModel, ExistingPassword, Name, Password
from .users import SESSION_USER_EXAMPLE, SessionUserPublic


class RegisterRequest(ContractModel):
    name: Name
    password: Password
    password_confirm: Password = Field(description="必须与 password 完全一致。", examples=["ExamplePass123"])

    @model_validator(mode="after")
    def confirmation_matches(self) -> Self:
        if self.password != self.password_confirm:
            raise ValueError("两次输入的密码不一致")
        return self


class SetupManagerRequest(RegisterRequest):
    setup_token: str | None = Field(default=None, min_length=1, description="PAYDESK_ENV=prod 必填且与 PAYDESK_SETUP_TOKEN 常量时间比较；dev 可省略。", examples=["example-setup-token"], json_schema_extra={"writeOnly": True})


class SetupStatusResponse(ContractModel):
    initialized: bool = Field(description="系统中存在任何用户即为 true。", examples=[False])
    setup_token_required: bool = Field(description="prod 为 true，dev 为 false。", examples=[True])


class LoginRequest(ContractModel):
    name: Name
    password: ExistingPassword


class AuthResponse(ContractModel):
    user: SessionUserPublic = Field(description="当前会话关联的用户公开资料，不含提成比例。", examples=[SESSION_USER_EXAMPLE])
    csrf_token: str = Field(min_length=1, description="当前会话 CSRF token；所有写请求在 X-CSRF-Token 头提交。", examples=["example-session-csrf-token"])


class RegisterResponse(ContractModel):
    user: SessionUserPublic = Field(description="创建的 employee，status 恒为 pending；不自动批准。", examples=[{**SESSION_USER_EXAMPLE, "status": "pending"}])


class ChangePasswordRequest(ContractModel):
    old_password: ExistingPassword
    new_password: Password
    new_password_confirm: Password = Field(description="必须与 newPassword 完全一致。", examples=["ExamplePass123"])

    @model_validator(mode="after")
    def confirmation_matches(self) -> Self:
        if self.new_password != self.new_password_confirm:
            raise ValueError("两次输入的新密码不一致")
        return self
