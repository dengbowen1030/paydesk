"""Manager-only WeCom contracts. Webhook values are write-only."""
import re
from typing import Annotated, Literal

from pydantic import Field, SecretStr, StrictBool, StringConstraints, field_validator

from .common import ContractModel, Identifier, SettingsVersion
from .schedules import IsoTimestamp


WecomKind = Literal["refund", "refund_update", "salary_transfer", "review_extras", "daily_summary", "alert", "test"]
WecomStatus = Literal["pending", "sent", "partial", "failed", "cancelled"]
SummaryTime = Annotated[str, Field(pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$", description="北京时间 HH:mm")]
BotName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]


def contains_url(value: str) -> bool:
    return bool(re.search(r"://|qyapi\.weixin\.qq\.com|webhook/send|\bkey\s*=", value, re.IGNORECASE))


class WecomRoutes(ContractModel):
    """Topic names follow the outbox protocol and keep their underscores."""
    refund: Identifier | None
    salary_transfer: Identifier | None = Field(alias="salary_transfer")
    review_extras: Identifier | None = Field(alias="review_extras")
    daily_summary: Identifier | None = Field(alias="daily_summary")
    alert: Identifier | None


class WecomBot(ContractModel):
    id: Identifier
    name: str
    enabled: bool
    configured: bool
    source: Literal["managed", "environment"]


class WecomSaveConfigRequest(ContractModel):
    version: SettingsVersion
    summary_time: SummaryTime
    routes: WecomRoutes


class WecomConfigResponse(WecomSaveConfigRequest):
    bots: list[WecomBot]
    failure_count: int = Field(ge=0)


class WecomSaveBotRequest(ContractModel):
    version: SettingsVersion
    id: Identifier | None = None
    name: BotName
    enabled: StrictBool
    webhook_url: SecretStr | None = Field(
        default=None, repr=False, description="新增必填，编辑时留空保留原地址。仅支持企业微信群机器人 Webhook。",
        json_schema_extra={"writeOnly": True},
    )

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        if not value.isprintable() or contains_url(value):
            raise ValueError("机器人名称不得包含地址或控制字符")
        return value


class WecomActionRequest(ContractModel):
    """Test and retry always use the stored destination and server-generated payload."""


class WecomQueuedResponse(ContractModel):
    id: Identifier


class WecomRecord(ContractModel):
    id: Identifier
    kind: WecomKind
    status: WecomStatus
    bot_id: Identifier
    bot_name: str
    summary: str
    attempts: int = Field(ge=0)
    created_at: IsoTimestamp
    sent_at: IsoTimestamp | None
    next_attempt_at: IsoTimestamp | None
    last_error: str | None
    can_retry: bool
    retry_count: int = Field(ge=0)


class WecomRecordsResponse(ContractModel):
    total: int = Field(ge=0)
    failure_count: int = Field(ge=0, description="所有筛选范围中的全局失败和部分失败总数。")
    items: list[WecomRecord]
