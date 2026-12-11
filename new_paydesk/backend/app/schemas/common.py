"""Shared public types; monetary values never cross the boundary as floats."""
from enum import StrEnum
from typing import Annotated
import unicodedata

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from pydantic.alias_generators import to_camel


class ContractModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, extra="forbid", serialize_by_alias=True)


def normalize_name(value: str) -> str:
    """NFKC then trim; database uniqueness applies to this exact normalized value."""
    if not isinstance(value, str):
        raise ValueError("姓名必须是字符串")
    normalized = unicodedata.normalize("NFKC", value).strip()
    if any(character.isspace() for character in normalized):
        raise ValueError("姓名中间不得含空白字符")
    return normalized


Name = Annotated[str, Field(min_length=2, max_length=20, description="NFKC 归一化后去首尾空白，2~20 字符，中间不得含任何空白；归一化后唯一，重名需加后缀。作为登录名，users.username 与 users.name 同值。", examples=["张三2"]), BeforeValidator(normalize_name)]
Identifier = Annotated[str, Field(min_length=1, max_length=128, description="稳定不透明标识，不随姓名变更。", examples=["user-1"])]
Version = Annotated[int, Field(strict=True, ge=1, description="客户端最后读取的版本；写事务内比较，过期返回 VERSION_CONFLICT。", examples=[1])]
SettingsVersion = Annotated[int, Field(strict=True, ge=0, description="配置版本，尚未配置为 0；写事务内比较，过期返回 VERSION_CONFLICT。", examples=[0])]
RateBp = Annotated[int, Field(strict=True, ge=0, le=10000, description="整数基点，7000 表示 70%。", examples=[7000])]
Cents = Annotated[int, Field(strict=True, ge=0, le=9223372036854775807, description="非负整数分，禁止小数与字符串金额。", examples=[2000])]
Password = Annotated[str, Field(min_length=8, max_length=128, description="8~128 字符，员工与店长统一规则；按原文处理，不归一化或裁剪。", examples=["ExamplePass123"], json_schema_extra={"writeOnly": True})]
ExistingPassword = Annotated[str, Field(min_length=1, max_length=128, description="当前密码原文，最多 128 字符。", examples=["ExamplePass123"], json_schema_extra={"writeOnly": True})]
Reason = Annotated[str, Field(max_length=2000, description="可选操作原因，随审计记录保存。", examples=["员工已离职"])]


class Role(StrEnum):
    MANAGER = "manager"
    EMPLOYEE = "employee"


class UserStatus(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    DISABLED = "disabled"


class ShopStatus(StrEnum):
    ACTIVE = "active"
    INACTIVE = "inactive"


class ShiftKey(StrEnum):
    MORNING = "morning"
    AFTERNOON = "afternoon"
    EVENING = "evening"
    OVERNIGHT = "overnight"


class SuccessResponse(ContractModel):
    success: bool = Field(description="操作是否成功。", examples=[True])
