"""M4 monthly settlement contracts with a separate minimal employee projection."""
from enum import StrEnum
from typing import Annotated, Any, Literal, Self

from pydantic import Field, model_validator

from .adjustments import AdjustmentItem, AdjustmentType
from .business import PositiveCents
from .common import Cents, ContractModel, Identifier, ShiftKey, UserStatus, Version
from .m4_common import YearMonth
from .schedules import IsoDate, IsoTimestamp, M2Reason, SignedCents


class WageAdjustmentItem(AdjustmentItem):
    """Only wage detail can contain a transfer. Manual adjustment input stays restricted."""
    type: AdjustmentType | Literal["换号调薪"]


class StatementKind(StrEnum):
    ORIGINAL = "original"
    DIFFERENCE = "difference"


class StatementStatus(StrEnum):
    PENDING = "pending"
    STALE = "stale"
    PUBLISHED = "published"
    CANCELLED = "cancelled"


class PaymentMethod(StrEnum):
    BANK = "bank"
    WECHAT = "wechat"
    ALIPAY = "alipay"
    CASH = "cash"
    OTHER = "other"


class ConfirmWageOutcome(StrEnum):
    CREATED_ORIGINAL = "created_original"
    CREATED_DIFFERENCE = "created_difference"
    REFRESHED_ORIGINAL = "refreshed_original"
    REFRESHED_DIFFERENCE = "refreshed_difference"
    CANCELLED_ZERO_DIFFERENCE = "cancelled_zero_difference"


class EmployeeMonthlyWageItem(ContractModel):
    month: YearMonth
    total_amount_cents: SignedCents
    last_published_at: IsoTimestamp | None


class EmployeeWagesResponse(ContractModel):
    role: Literal["employee"] = "employee"
    items: list[EmployeeMonthlyWageItem]


class WageStatementBrief(ContractModel):
    id: int
    revision: int = Field(ge=1)
    kind: StatementKind
    status: StatementStatus
    is_stale: bool
    amount_cents: SignedCents
    target_total_cents: SignedCents
    version: Version
    created_at: IsoTimestamp


class WagePaymentItem(ContractModel):
    id: int
    statement_id: int
    amount_cents: PositiveCents
    paid_on: IsoDate
    method: PaymentMethod
    note: str
    actor_name: str
    created_at: IsoTimestamp
    voided: bool
    voided_at: IsoTimestamp | None


class SettlementEventItem(ContractModel):
    id: int
    action: str
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    before: dict[str, Any] | None
    after: dict[str, Any]


class WageStatementItem(ContractModel):
    id: int
    employee_id: Identifier
    month: YearMonth
    revision: int = Field(ge=1)
    kind: StatementKind
    status: StatementStatus
    is_stale: bool
    base_statement_id: int | None
    amount_cents: SignedCents
    target_total_cents: SignedCents
    source_hash: str
    paid_cents: Cents
    remaining_cents: SignedCents
    recovery_required: bool
    version: Version
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    published_at: IsoTimestamp | None
    cancelled_at: IsoTimestamp | None
    snapshot: dict[str, Any]
    payments: list[WagePaymentItem]
    history: list[SettlementEventItem]


class WageShiftUnitItem(ContractModel):
    shift_id: Identifier
    date: IsoDate
    slot: ShiftKey
    shop_ids: list[Identifier]
    shop_names: list[str]
    revision: int | None
    amount_cents: SignedCents | None
    shop_amounts: dict[Identifier, SignedCents | None]
    stale: bool
    issues: list[str]


class HistoricalWageSourceItem(ContractModel):
    record_id: Identifier
    version: Version
    date: IsoDate
    shop_id: Identifier
    calculated_cents: SignedCents
    input_state: Literal["blank", "partial", "recorded"]
    rate_source: str
    formula_source: str
    is_future: bool


class HistoricalWageSummary(ContractModel):
    historical_calculated_cents: SignedCents = 0
    historical_record_count: int = Field(default=0, ge=0)
    historical_incomplete_count: int = Field(default=0, ge=0)
    historical_future_count: int = Field(default=0, ge=0)
    historical_completion_status: Literal["unknown"] = "unknown"
    historical_publication_status: Literal["unknown"] = "unknown"
    historical_payment_status: Literal["unknown"] = "unknown"


class ManagerEmployeeWageRow(HistoricalWageSummary):
    employee_id: Identifier
    employee_name: str
    employee_status: UserStatus
    shift_count: int = Field(ge=0)
    ready_shift_count: int = Field(ge=0)
    missing_shift_count: int = Field(ge=0)
    stale_shift_count: int = Field(ge=0)
    shift_commission_cents: SignedCents
    bonus_cents: Cents
    deduction_cents: Cents
    net_adjustment_cents: SignedCents
    adjustment_count: int = Field(ge=0)
    latest_total_cents: SignedCents
    source_hash: str
    issues: list[str]
    can_confirm_or_refresh: bool
    has_published: bool
    published_total_cents: SignedCents
    last_published_target_cents: SignedCents | None
    proposed_diff_cents: SignedCents
    has_unconfirmed_diff: bool
    latest_revision: int = Field(ge=0)
    pending_statement: WageStatementBrief | None
    paid_cents: Cents
    positive_remaining_cents: Cents
    negative_recovery_cents: SignedCents


class ManagerWagesMonthSummary(HistoricalWageSummary):
    latest_total_cents: SignedCents
    published_total_cents: SignedCents
    paid_total_cents: Cents
    positive_remaining_cents: Cents
    negative_recovery_cents: SignedCents
    pending_count: int = Field(ge=0)
    stale_pending_count: int = Field(ge=0)
    unconfirmed_diff_count: int = Field(ge=0)


class ManagerWagesOverviewResponse(ContractModel):
    role: Literal["manager"] = "manager"
    month: YearMonth
    summary: ManagerWagesMonthSummary
    items: list[ManagerEmployeeWageRow]


WagesOverviewResponse = Annotated[
    EmployeeWagesResponse | ManagerWagesOverviewResponse, Field(discriminator="role")
]


class ManagerEmployeeWageDetailResponse(HistoricalWageSummary):
    historical_items: list[HistoricalWageSourceItem] = Field(default_factory=list)
    employee_id: Identifier
    employee_name: str
    employee_status: UserStatus
    month: YearMonth
    shifts: list[WageShiftUnitItem]
    adjustments: list[WageAdjustmentItem]
    shift_commission_cents: SignedCents
    bonus_cents: Cents
    deduction_cents: Cents
    net_adjustment_cents: SignedCents
    latest_total_cents: SignedCents
    source_hash: str
    issues: list[str]
    can_confirm_or_refresh: bool
    latest_revision: int = Field(ge=0)
    base_statement_id: int | None
    last_published_target_cents: SignedCents | None
    proposed_diff_cents: SignedCents
    has_unconfirmed_diff: bool
    pending_statement_id: int | None
    pending_is_stale: bool
    published_total_cents: SignedCents
    paid_cents: Cents
    positive_remaining_cents: Cents
    negative_recovery_cents: SignedCents
    statements: list[WageStatementItem]


class ConfirmWageStatementRequest(ContractModel):
    employee_id: Identifier
    month: YearMonth
    source_hash: str = Field(min_length=16, max_length=128)
    latest_revision: int = Field(strict=True, ge=0)
    expected_pending_id: Annotated[int, Field(strict=True, ge=1)] | None = None
    expected_pending_version: Version | None = None
    reason: M2Reason

    @model_validator(mode="after")
    def paired_pending_tokens(self) -> Self:
        if (self.expected_pending_id is None) != (self.expected_pending_version is None):
            raise ValueError("expectedPendingId 与 expectedPendingVersion 必须同时提供或同时为空")
        return self


class ConfirmWageStatementResponse(ContractModel):
    outcome: ConfirmWageOutcome
    cancelled_statement_id: int | None
    statement: WageStatementItem | None
    detail: ManagerEmployeeWageDetailResponse


class WageStatementActionRequest(ContractModel):
    version: Version
    reason: M2Reason


class CreateWagePaymentRequest(ContractModel):
    version: Version
    amount_cents: PositiveCents
    paid_on: IsoDate
    method: PaymentMethod
    note: str = Field(default="", max_length=500)
    reason: M2Reason


class VoidWagePaymentRequest(ContractModel):
    version: Version
    reason: M2Reason


class WageStatementMutationResponse(ContractModel):
    statement: WageStatementItem
    detail: ManagerEmployeeWageDetailResponse
