"""M4 per-shop payroll contracts; all public monetary values use integer cents."""
from enum import StrEnum
from typing import Annotated, Any, Literal, Self

from pydantic import Field, model_validator

from .business import BusinessEntryItem
from .common import Cents, ContractModel, Identifier, RateBp, ShiftKey, UserStatus
from .m4_common import YearMonth
from .schedules import IsoDate, IsoTimestamp, M2Reason, ManagerScheduleItem, SignedCents


class ParameterSource(StrEnum):
    SHIFT_OVERRIDE = "shift_override"
    FROZEN_SNAPSHOT = "frozen_snapshot"
    EMPLOYEE = "employee"
    SHOP = "shop"
    GLOBAL = "global"
    DEFAULT_FORMULA = "default_formula"
    UNSET = "unset"


class PayrollShopCalculation(ContractModel):
    commute_cents: SignedCents
    refund_cents: Cents
    transfer_cents: Cents
    commission_cents: Cents
    deposit_cents: Cents
    cost_cents: Cents
    after_sales_cents: Cents
    rate_bp: RateBp
    ad_cents: Cents
    formula_id: Identifier
    formula_version: int = Field(ge=1)
    formula_name: str
    formula_expr: str
    unrounded_yuan: str = Field(description="舍入前精确 Decimal 元字符串，不使用浮点数。")
    amount_cents: SignedCents
    rounding_mode: Literal["ROUND_HALF_UP"] = "ROUND_HALF_UP"


class PayrollShopSnapshotItem(ContractModel):
    id: int
    shift_id: Identifier
    shop_id: Identifier
    shop_name: str
    revision: int = Field(ge=1)
    source_hash: str
    shop_source_hash: str
    input_version: int = Field(ge=0)
    calculation: PayrollShopCalculation
    actor_name: str
    reason: str
    created_at: IsoTimestamp


class PayrollShopUnitDetail(ContractModel):
    shop_id: Identifier
    shop_name: str
    review_checked: bool
    start_cents: SignedCents | None
    end_cents: SignedCents | None
    commute_cents: SignedCents | None
    review_version: int = Field(ge=0)
    attributed_entries: list[BusinessEntryItem]
    pending_business_count: int = Field(ge=0)
    rate_bp: RateBp | None
    rate_source: ParameterSource
    ad_cents: Cents | None
    ad_source: ParameterSource
    formula_id: Identifier
    formula_version: int = Field(ge=1)
    formula_name: str
    formula_expr: str
    formula_source: ParameterSource
    input_version: int = Field(ge=0, description="payroll_shop_inputs.version；未保存单独覆盖时为 0。")
    shop_source_hash: str
    issues: list[str]
    preview_calculation: PayrollShopCalculation | None
    latest_snapshot: PayrollShopSnapshotItem | None
    stale: bool


class PayrollShiftRevisionItem(ContractModel):
    revision: int = Field(ge=1)
    total_amount_cents: SignedCents
    source_hash: str
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    shop_snapshots: list[PayrollShopSnapshotItem]


class PayrollEventItem(ContractModel):
    id: int
    kind: str
    target_id: str
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    before: dict[str, Any] | None
    after: dict[str, Any]


class ShiftPayrollDetailResponse(ContractModel):
    shift: ManagerScheduleItem
    source_hash: str
    ready_for_snapshot: bool
    has_snapshot: bool
    stale: bool
    latest_revision: int = Field(ge=0)
    issues: list[str]
    total_preview_cents: SignedCents | None
    total_snapshot_cents: SignedCents | None
    shops: list[PayrollShopUnitDetail]
    history: list[PayrollShiftRevisionItem]
    input_history: list[PayrollEventItem]


class PayrollOverviewShiftItem(ContractModel):
    shift: ManagerScheduleItem
    ready_for_snapshot: bool
    has_snapshot: bool
    stale: bool
    latest_revision: int = Field(ge=0)
    issues: list[str]
    total_preview_cents: SignedCents | None
    total_snapshot_cents: SignedCents | None
    shop_amounts: dict[Identifier, SignedCents | None]


class PayrollOverviewResponse(ContractModel):
    date: IsoDate
    today_beijing: IsoDate
    draft_total_cents: SignedCents
    ready_count: int = Field(ge=0)
    missing_count: int = Field(ge=0)
    stale_count: int = Field(ge=0)
    items: list[PayrollOverviewShiftItem]


class PayrollMonthlyEmployeeItem(ContractModel):
    employee_id: Identifier
    employee_name: str
    employee_status: UserStatus
    shift_count: int = Field(ge=0)
    snapshot_count: int = Field(ge=0)
    missing_count: int = Field(ge=0)
    stale_count: int = Field(ge=0)
    shift_commission_cents: SignedCents
    bonus_cents: Cents
    deduction_cents: Cents
    net_adjustment_cents: SignedCents
    total_wage_cents: SignedCents


class PayrollMonthlyResponse(ContractModel):
    month: YearMonth
    shop_id: Identifier | None
    total_shift_commission_cents: SignedCents
    total_bonus_cents: Cents
    total_deduction_cents: Cents
    total_wage_cents: SignedCents
    missing_count: int = Field(ge=0)
    stale_count: int = Field(ge=0)
    items: list[PayrollMonthlyEmployeeItem]


class PayrollShopInputUpdateItem(ContractModel):
    shop_id: Identifier
    version: int = Field(strict=True, ge=0)
    rate_bp: RateBp
    ad_cents: Cents
    formula_id: Identifier


class SavePayrollShopInputsRequest(ContractModel):
    items: list[PayrollShopInputUpdateItem] = Field(min_length=1, max_length=50, description="按门店批量保存参数；shopId 不可重复，整批原子写入。")
    reason: M2Reason

    @model_validator(mode="after")
    def distinct_shops(self) -> Self:
        if len({item.shop_id for item in self.items}) != len(self.items):
            raise ValueError("逐店算薪参数的店铺不可重复")
        return self


class GeneratePayrollSnapshotRequest(ContractModel):
    source_hash: str = Field(min_length=16, max_length=128)
    latest_revision: int = Field(strict=True, ge=0)
    shop_input_versions: dict[Identifier, Annotated[int, Field(strict=True, ge=0)]]
    reason: M2Reason


class PayrollWeekBreakdown(ContractModel):
    commute_cents: SignedCents | None
    refund_cents: Cents | None
    transfer_cents: Cents | None
    commission_cents: Cents | None
    deposit_cents: Cents | None
    cost_cents: Cents | None
    after_sales_cents: Cents | None
    ad_cents: Cents | None


class PayrollWeekItem(PayrollOverviewShiftItem):
    source_hash: str
    shop_input_versions: dict[Identifier, int]
    review_complete: bool = Field(description="各店凭证及归属业务均已核对，不表示计薪参数已齐。")
    performance_cents: SignedCents | None = Field(description="整班各店均可按标准公式计算时的计提业绩。")
    ad_cents: Cents | None = Field(description="整班各店均可按标准公式计算时的投流费合计。")
    breakdown: PayrollWeekBreakdown | None = Field(
        default=None, description="逐店汇总的上下班差额、各类业务原额及配置投流。优先使用有效快照，否则使用当前试算。"
        "整班无法试算时为 null，单项超出安全整数范围时仅该项为 null。",
    )


class PayrollWeekConfirmedShift(ContractModel):
    shift_id: Identifier
    date: IsoDate
    slot: ShiftKey
    shop_names: list[str]
    amount_cents: SignedCents
    revision: int = Field(ge=1)


class PayrollWeekConfirmation(ContractModel):
    week_start: IsoDate
    employee_id: Identifier
    total_cents: SignedCents
    actor_name: str
    created_at: IsoTimestamp
    items: list[PayrollWeekConfirmedShift]


class PayrollWeekResponse(ContractModel):
    week_start: IsoDate
    items: list[PayrollWeekItem]
    history: list[PayrollWeekConfirmation]


class PayrollWeekShiftVersion(ContractModel):
    shift_id: Identifier
    source_hash: str = Field(min_length=16, max_length=128)
    latest_revision: int = Field(strict=True, ge=0)
    shop_input_versions: dict[Identifier, Annotated[int, Field(strict=True, ge=0)]]


class ConfirmPayrollWeekRequest(ContractModel):
    week_start: IsoDate
    employee_id: Identifier
    items: list[PayrollWeekShiftVersion] = Field(min_length=1, description="员工在该周所有有效班次的版本，含已确认班次。")
    reason: M2Reason

    @model_validator(mode="after")
    def distinct_shifts(self) -> Self:
        if len({item.shift_id for item in self.items}) != len(self.items):
            raise ValueError("周工资确认不可重复提交同一班次")
        return self
