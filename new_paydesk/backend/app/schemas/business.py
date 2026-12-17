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
    SALARY_TRANSFER = "salaryTransfer"


class SalaryDirection(StrEnum):
    SENDER_PLUS = "senderPlus"
    SENDER_MINUS = "senderMinus"


class AttributionMode(StrEnum):
    WINDOW = "window"
    MANUAL = "manual"
    RECENT = "recent"
    EMPLOYEE = "employee"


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


class SalaryPeer(ContractModel):
    employee_id: Identifier
    employee_name: str


class BusinessEntryItem(ContractModel):
    review_on_behalf_of_employee_id: Identifier | None = Field(
        default=None, description="店长通过核对页代录的源班员工。代录调薪的业务发起方为该员工，操作店长保存在首版历史和审计中。",
    )
    is_after_shift_supplement: bool = Field(default_factory=bool, description="是否由员工通过下班补充首次提交。编辑、核对及撤回不改变来源。")
    salary_peer: SalaryPeer | None = Field(default=None, description="换号调薪的对方员工。直接选人时，业务和核对归发起班次，对方无须有排班。")
    salary_direction: SalaryDirection | None = Field(default=None, description="仅换号调薪使用。senderPlus 为提交人加、对方减，senderMinus 反向。")
    withdrawn_at: IsoTimestamp | None = None
    withdrawal_reason: str | None = None
    can_withdraw: bool = False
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
    review_shift_targets: list[ShiftBrief] = Field(
        default_factory=list, description="仅店长核对用。本班与本店前3班，按员工去重并保留原归属。无需上班打卡。",
    )
    salary_employee_targets: list[SalaryPeer] = Field(default_factory=list, description="换号调薪可选的其他已启用员工，仅含编号和姓名，与排班无关。")
    date: IsoDate
    attribution_at: IsoTimestamp
    window_shifts: list[ShiftBrief]
    date_shifts: list[ShiftBrief]
    recent_employee_targets: list[BusinessEmployeeTarget] = Field(default_factory=list, description="本店源班之前最近3个有效班次中的员工，先截取3班再按员工去重；本人源班优先，已有业务目标保留。仅源班员工或原提交人已在本店打卡后可见。")


class SaveBusinessEntryRequest(ContractModel):
    version: SettingsVersion = Field(description="0 表示新建，>=1 表示修改。")
    review_on_behalf_of_employee_id: Identifier | None = Field(
        default=None, description="仅店长核对页新建时填写源班员工编号，须填写原因。普通业务用 manual，调薪用 employee。",
    )
    is_after_shift_supplement: bool = Field(default_factory=bool, strict=True, description="本人本班本店完成下班打卡后，新增补充时传 true。普通录入与修改省略。")
    source_shift_id: Identifier
    shop_id: Identifier
    type: BusinessType
    salary_direction: SalaryDirection | None = Field(default=None, description="换号调薪必填，金额仅填一次正整数分。")
    amount_cents: PositiveCents
    occurred_at: BeijingTimestamp | None = Field(default=None, description="新建省略时使用服务端首次发送时间；编辑省略保留原时间。")
    attribution_mode: AttributionMode
    target_employee_id: Identifier | None = Field(default=None, description="employee 模式直接选择换号调薪对方，window/recent 模式必须与计薪目标班次的员工一致。")
    target_shift_id: Identifier | None = Field(default=None, description="普通业务和旧版按班次调薪必填，直接选人调薪请省略。")
    file_ids: list[Identifier] = Field(min_length=1, max_length=3, json_schema_extra={"uniqueItems": True})
    note: str = Field(default="", max_length=2000)
    reason: str = Field(default="", max_length=500, description="version >= 1 时必填且不得全为空白。")

    @model_validator(mode="after")
    def attribution_images_and_edit_reason(self) -> Self:
        direct = self.attribution_mode == AttributionMode.EMPLOYEE
        if self.type == BusinessType.SALARY_TRANSFER:
            if self.salary_direction is None or not (direct or self.attribution_mode == AttributionMode.RECENT):
                raise ValueError("换号调薪必须选择对方员工并指定调薪方向")
        elif self.salary_direction is not None or direct:
            raise ValueError("仅换号调薪可以直接选人并指定调薪方向")
        if direct and self.target_shift_id is not None:
            raise ValueError("直接选择对方员工时无需指定班次")
        if not direct and self.target_shift_id is None:
            raise ValueError("请指定归属班次")
        if self.attribution_mode != AttributionMode.MANUAL and self.target_employee_id is None:
            raise ValueError("请指定员工")
        if len(self.file_ids) != len(set(self.file_ids)):
            raise ValueError("业务图片不可重复")
        if self.version >= 1 and not self.reason.strip():
            raise ValueError("修改业务必须填写原因")
        return self


class SaveBusinessEntryResponse(ContractModel):
    entry: BusinessEntryItem


class WithdrawBusinessEntryRequest(ContractModel):
    version: Version
    reason: str = Field(min_length=1, max_length=500, pattern=r"\S", description="撤回原因，保留在操作记录中。")
