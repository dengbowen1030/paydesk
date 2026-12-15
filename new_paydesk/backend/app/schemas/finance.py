"""M5 finance contracts. Missing days are explicit, never synthetic zero ledgers."""
from typing import Annotated, Any, Literal

from pydantic import Field

from .common import ContractModel, Identifier, SettingsVersion, Version
from .m4_common import YearMonth
from .schedules import IsoDate, IsoTimestamp, M2Reason

SafeCents = Annotated[int, Field(strict=True, ge=0, le=9007199254740991, description="精确非负整数分，JavaScript安全整数范围。")]
SafeSignedCents = Annotated[int, Field(strict=True, ge=-9007199254740991, le=9007199254740991, description="精确有符号整数分，JavaScript安全整数范围。")]
PositiveSafeCents = Annotated[int, Field(strict=True, gt=0, le=9007199254740991)]


class FinanceWarning(ContractModel):
    code: str
    message: str
    shop_id: Identifier | None = None
    date: IsoDate | None = None
    count: int = Field(default=0, ge=0)


class FinanceEvent(ContractModel):
    id: int
    action: str
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    before: dict[str, Any] | None
    after: dict[str, Any]


class DailyAmounts(ContractModel):
    revenue_cents: SafeCents = Field(description="闲鱼流水")
    transfer_cents: SafeCents
    refund_cents: SafeCents
    cost_cents: SafeCents
    ad_spend_cents: SafeCents
    share_cents: SafeCents = Field(description="租号分成，仅参考，不扣利润")


class DailyLedgerItem(DailyAmounts):
    linked_business: bool = False
    reference_cost_cents: SafeCents = 0
    id: Identifier
    shop_id: Identifier
    shop_name: str
    date: IsoDate
    refund_manual: bool
    transfer_manual: bool
    reference_refund_cents: SafeCents
    reference_transfer_cents: SafeCents
    actual_revenue_cents: SafeSignedCents
    gross_profit_cents: SafeSignedCents
    ledger_profit_cents: SafeSignedCents
    note: str
    version: Version
    voided: bool
    is_historical: bool
    legacy_locked: bool
    source_record_id: Identifier | None
    updated_at: IsoTimestamp
    history: list[FinanceEvent] = Field(default_factory=list)


class MissingLedgerDay(ContractModel):
    reference_transfer_cents: SafeCents = 0
    reference_refund_cents: SafeCents = 0
    reference_cost_cents: SafeCents = 0
    shop_id: Identifier
    shop_name: str
    date: IsoDate
    state: Literal["not_recorded", "voided"]


class DailyLedgersResponse(ContractModel):
    items: list[DailyLedgerItem]
    missing_days: list[MissingLedgerDay]
    warnings: list[FinanceWarning]


class CreateDailyLedgerRequest(DailyAmounts):
    linked_business: bool | None = Field(default=None, description="由归属班次的已核对业务实时汇总转账、退款和成本。旧账保持原值。")
    shop_id: Identifier
    date: IsoDate
    refund_manual: bool = False
    transfer_manual: bool = False
    note: str = Field(default="", max_length=2000)
    reason: M2Reason


class UpdateDailyLedgerRequest(CreateDailyLedgerRequest):
    version: Version


class FinanceVersionRequest(ContractModel):
    version: Version
    reason: M2Reason


class DailyLedgerResponse(ContractModel):
    ledger: DailyLedgerItem


class ExpenseItem(ContractModel):
    id: Identifier
    shop_id: Identifier
    shop_name: str
    date: IsoDate
    nature: Literal["income", "expense"]
    type: str
    amount_cents: PositiveSafeCents
    note: str
    version: Version
    voided: bool
    is_historical: bool
    legacy_locked: bool
    source_record_id: Identifier | None
    updated_at: IsoTimestamp
    history: list[FinanceEvent] = Field(default_factory=list)


class ExpensesResponse(ContractModel):
    items: list[ExpenseItem]
    income_cents: SafeCents
    expense_cents: SafeCents


class CreateExpenseRequest(ContractModel):
    shop_id: Identifier
    date: IsoDate
    nature: Literal["income", "expense"]
    type: str = Field(min_length=1, max_length=100)
    amount_cents: PositiveSafeCents
    note: str = Field(default="", max_length=2000)
    reason: M2Reason


class UpdateExpenseRequest(CreateExpenseRequest):
    version: Version


class ExpenseResponse(ContractModel):
    expense: ExpenseItem


class MonthFeeItem(ContractModel):
    shop_id: Identifier
    shop_name: str
    month: YearMonth
    amount_cents: SafeCents
    version: SettingsVersion
    is_historical: bool = False
    legacy_locked: bool = False


class MonthFeesResponse(ContractModel):
    items: list[MonthFeeItem]
    total_cents: SafeCents


class SaveMonthFeeRequest(ContractModel):
    amount_cents: SafeCents
    version: SettingsVersion
    reason: M2Reason


class MonthFeeResponse(ContractModel):
    fee: MonthFeeItem


class ProfitTotals(ContractModel):
    revenue_cents: SafeCents
    transfer_cents: SafeCents
    refund_cents: SafeCents
    actual_revenue_cents: SafeSignedCents
    cost_cents: SafeCents
    gross_profit_cents: SafeSignedCents
    ad_spend_cents: SafeCents
    ledger_profit_cents: SafeSignedCents
    wages_cents: SafeSignedCents = Field(description="该店应发工资，包含有效奖惩，不以实际付款替代")
    other_expense_cents: SafeCents
    other_income_cents: SafeCents
    month_fee_cents: SafeCents
    net_profit_cents: SafeSignedCents | None = Field(description="缺流水或工资未就绪时为null，不将缺失收入当零")
    legacy_calculated_net_cents: SafeSignedCents | None = Field(default=None, description="仅用于同份旧备份对账的旧程序计算值，不代表完整经营利润")
    recorded_days: int = Field(ge=0)
    missing_days: int = Field(ge=0)


class ProfitPeriod(ProfitTotals):
    period: str = Field(description="日YYYY-MM-DD或月YYYY-MM，供趋势图使用")
    shop_id: Identifier | None = None
    shop_name: str | None = None


class HandoffBreakdown(ContractModel):
    """Only current, valid payroll snapshots. These amounts are not additional ledger costs."""
    commute_cents: SafeSignedCents
    refund_cents: SafeCents
    transfer_cents: SafeCents
    commission_cents: SafeCents
    deposit_cents: SafeCents
    cost_cents: SafeCents
    after_sales_cents: SafeCents


class WageBreakdown(ContractModel):
    shop_names: list[str] = Field(default_factory=list)
    ad_cents: SafeCents | None = None
    key: str
    label: str
    shifts: int
    pending: int
    commission_cents: SafeSignedCents
    bonus_cents: SafeCents
    deduction_cents: SafeCents
    total_cents: SafeSignedCents | None


class ProfitReportResponse(ContractModel):
    handoff: HandoffBreakdown | None = None
    employees: list[WageBreakdown] = Field(default_factory=list)
    shifts: list[WageBreakdown] = Field(default_factory=list)
    year: int
    month: YearMonth | None
    shop_id: Identifier | None
    totals: ProfitTotals
    periods: list[ProfitPeriod]
    shops: list[ProfitPeriod]
    warnings: list[FinanceWarning]

