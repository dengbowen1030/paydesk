"""M3 classified business contracts; all money is strict integer cents."""
from datetime import datetime, timedelta, timezone
from enum import StrEnum
from typing import Annotated, Any, Self

from pydantic import AfterValidator, Field, model_validator

from .common import ContractModel, Identifier, SettingsVersion, Version
from .m3_common import ShiftBrief
from .proofs import ReviewCheckStatus
from .schedules import EmployeeScheduleItem, IsoDate, IsoTimestamp


class BusinessType(StrEnum):
    REFUND = "refund"
    TRANSFER = "transfer"
    USED_DEPOSIT = "usedDeposit"
    DEPOSIT = "deposit"
    COST = "cost"
    AFTER_SALES = "afterSales"


class AttributionMode(StrEnum):
    WINDOW = "window"
    MANUAL = "manual"
    RECENT = "recent"


PositiveCents = Annotated[int, Field(strict=True, gt=0, le=99_999_999_999, description="正整数分，严禁 0、负数或小数")]
BusinessEntryId = Annotated[str, Field(min_length=16, max_length=80, pattern=r"^[A-Za-z0-9_-]{16,80}$")]


def beijing_timestamp(value: str) -> str:
    try:
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None or parsed.utcoffset() is None:
            raise ValueError("业务发生时间必须包含时区")
        return parsed.astimezone(timezone(timedelta(hours=8))).isoformat()
    except (ValueError, OverflowError) as error:
        raise ValueError("业务发生时间无法转换为北京时间") from error


BeijingTimestamp = Annotated[
    str,
    Field(
        pattern=r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)$",
        description="带时区的 ISO8601 时间，允许分钟或秒精度；统一输出北京时间 +08:00。",
        examples=["2026-12-02T06:30+08:00"],
    ),
    AfterValidator(beijing_timestamp),
]


class BusinessVersionItem(ContractModel):
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    before: dict[str, Any] | None
    after: dict[str, Any]


class BusinessEntryItem(ContractModel):
    rejection_reason: str | None = Field(default=None, description="分类业务尚待修正的不通过原因，仅原提交人与店长可见。")
    rejected_at: IsoTimestamp | None = None
    id: BusinessEntryId
    attribution_mode: AttributionMode
    source_shift_id: Identifier
    target_shift_id: Identifier
    source_shift: ShiftBrief
    target_shift: ShiftBrief
    shop_id: Identifier
    shop_name: str
    submitter_id: Identifier
    submitter_name: str
    type: BusinessType
    type_label: str
    formula_module: str
    amount_cents: PositiveCents
    occurred_at: BeijingTimestamp
    file_ids: list[Identifier] = Field(min_length=1, max_length=3)
    note: str
    first_submitted_at: IsoTimestamp = Field(description="首次提交时间，不随修改重置。")
    edit_expires_at: IsoTimestamp
    updated_at: IsoTimestamp
    version: Version
    checked_status: ReviewCheckStatus
    can_edit: bool
    history: list[BusinessVersionItem]


class ShiftBusinessEntriesResponse(ContractModel):
    shift: EmployeeScheduleItem
    default_shop_ids: list[Identifier]
    server_now_epoch_ms: int = Field(strict=True, ge=0)
    items: list[BusinessEntryItem]


class BusinessEmployeeTarget(ContractModel):
    employee_id: Identifier
    employee_name: str
    target_shift_id: Identifier


class BusinessTargetsResponse(ContractModel):
    date: IsoDate
    attribution_at: IsoTimestamp
    window_shifts: list[ShiftBrief]
    date_shifts: list[ShiftBrief]
    recent_employee_targets: list[BusinessEmployeeTarget] = Field(default_factory=list, description="本店源班之前最近3个有效班次中的员工，先截取3班再按员工去重；本人源班优先，已有业务目标保留。仅源班员工或原提交人已在本店打卡后可见。")


class SaveBusinessEntryRequest(ContractModel):
    version: SettingsVersion = Field(description="0 表示新建，>=1 表示修改。")
    source_shift_id: Identifier
    shop_id: Identifier
    type: BusinessType
    amount_cents: PositiveCents
    occurred_at: BeijingTimestamp | None = Field(default=None, description="新建省略时使用服务端首次发送时间；编辑省略保留原时间。")
    attribution_mode: AttributionMode
    target_employee_id: Identifier | None = Field(default=None, description="window/recent 模式必填，必须与计薪目标班次的员工一致。")
    target_shift_id: Identifier
    file_ids: list[Identifier] = Field(min_length=1, max_length=3, json_schema_extra={"uniqueItems": True})
    note: str = Field(default="", max_length=2000)
    reason: str = Field(default="", max_length=500, description="version >= 1 时必填且不得全为空白。")

    @model_validator(mode="after")
    def attribution_images_and_edit_reason(self) -> Self:
        if self.attribution_mode in {AttributionMode.WINDOW, AttributionMode.RECENT} and self.target_employee_id is None:
            raise ValueError("window/recent 归属必须指定员工")
        if len(self.file_ids) != len(set(self.file_ids)):
            raise ValueError("业务图片不可重复")
        if self.version >= 1 and not self.reason.strip():
            raise ValueError("修改业务必须填写原因")
        return self


class SaveBusinessEntryResponse(ContractModel):
    entry: BusinessEntryItem
