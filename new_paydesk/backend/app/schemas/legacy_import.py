"""M5 immutable JSON source, mapping, revisions and seven-module editor contracts."""
from typing import Annotated, Any, Literal

from pydantic import Field

from .common import ContractModel, Identifier, RateBp, ShiftKey, Version
from .finance import SafeCents, SafeSignedCents
from .m4_common import YearMonth
from .schedules import IsoDate, IsoTimestamp, M2Reason

Sha256 = Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]
LegacyKind = Literal["shifts", "daily", "adjustments", "expenses", "monthFees"]


class LegacyCounts(ContractModel):
    shops: int
    employees: int
    shifts: int
    daily: int
    adjustments: int
    expenses: int
    formulas: int


class LegacyDateRange(ContractModel):
    first_date: IsoDate | None
    last_date: IsoDate | None


class LegacyMappingCandidate(ContractModel):
    legacy_id: str
    name: str
    candidate_ids: list[Identifier]
    suggested_action: Literal["create", "link", "resolve"]


class LegacyConflict(ContractModel):
    key: str
    kind: str
    legacy_id: str
    type: Literal["unchanged", "revision", "live_conflict", "invalid", "mapping"]
    message: str
    current_record_id: Identifier | None = None
    current_version: int | None = None


class ImportBatchItem(ContractModel):
    id: Identifier
    name: str
    source_kind: Literal["json", "manual"]
    original_available: bool
    raw_sha256: Sha256 | None
    normalized_sha256: Sha256
    source_version: int | None
    status: Literal["prepared", "committed", "duplicate"]
    version: Version
    counts: LegacyCounts
    shift_range: LegacyDateRange
    daily_range: LegacyDateRange
    warnings: list[str]
    duplicate_of: Identifier | None
    created_at: IsoTimestamp
    committed_at: IsoTimestamp | None
    publication_status: Literal["unknown"] = "unknown"
    payment_status: Literal["unknown"] = "unknown"


class ImportPreviewResponse(ContractModel):
    batch: ImportBatchItem
    shops: list[LegacyMappingCandidate]
    employees: list[LegacyMappingCandidate]
    conflicts: list[LegacyConflict]
    can_commit: bool


class ImportBatchesResponse(ContractModel):
    items: list[ImportBatchItem]


class LegacyMappingChoice(ContractModel):
    legacy_id: str = Field(min_length=1, max_length=128)
    target_id: Identifier | None = Field(default=None, description="null表示显式新建，否则关联已有对象")
    name: str | None = Field(default=None, max_length=100, description="新建或重名消歧时的目标名称")


class LegacyConflictChoice(ContractModel):
    key: str
    action: Literal["skip", "revise"]
    version: Version | None = None


class CommitImportRequest(ContractModel):
    version: Version
    shops: list[LegacyMappingChoice]
    employees: list[LegacyMappingChoice]
    conflicts: list[LegacyConflictChoice] = Field(default_factory=list)
    reason: M2Reason


class CreatedLegacyAccount(ContractModel):
    user_id: Identifier
    name: str
    initial_password: str = Field(description="仅创建账号时返回给本次操作店长；不得写审计明文或公开日志")


class CommitImportResponse(ContractModel):
    batch: ImportBatchItem
    imported_count: int
    revised_count: int
    skipped_count: int
    duplicate: bool
    accounts: list[CreatedLegacyAccount]
    warnings: list[str]


class LegacyModules(ContractModel):
    commute_start: list[SafeSignedCents] = Field(max_length=100, description="上下班模块上班多格，空数组保留为空白")
    commute_end: list[SafeSignedCents] = Field(max_length=100)
    refund: list[SafeSignedCents] = Field(max_length=100)
    transfer: list[SafeSignedCents] = Field(max_length=100)
    commission: list[SafeSignedCents] = Field(max_length=100, description="旧佣金语义对应usedDeposit")
    deposit: list[SafeSignedCents] = Field(max_length=100)
    cost: list[SafeSignedCents] = Field(max_length=100)
    after_sales: list[SafeSignedCents] = Field(max_length=100)


class LegacyRevisionItem(ContractModel):
    version: Version
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    source: dict[str, Any]
    calculated_cents: SafeSignedCents | None


class LegacyShiftItem(ContractModel):
    id: Identifier
    import_id: Identifier
    legacy_id: str
    shop_id: Identifier
    shop_name: str
    employee_id: Identifier
    employee_name: str
    date: IsoDate
    slot: ShiftKey
    modules: LegacyModules
    checked_modules: dict[str, list[bool]]
    rate_bp: RateBp
    ad_spend_cents: SafeCents
    formula_expr: str
    calculated_cents: SafeSignedCents
    input_state: Literal["blank", "partial", "recorded"]
    completion_status: Literal["unknown"] = "unknown"
    is_future: bool
    publication_status: Literal["unknown"] = "unknown"
    payment_status: Literal["unknown"] = "unknown"
    is_historical: Literal[True] = True
    legacy_locked: Literal[True] = True
    version: Version
    note: str
    history: list[LegacyRevisionItem] = Field(default_factory=list)


class LegacyShiftsResponse(ContractModel):
    items: list[LegacyShiftItem]
    total: int


class LegacyShiftResponse(ContractModel):
    shift: LegacyShiftItem


class CreateLegacyShiftRequest(ContractModel):
    import_id: Identifier | None = Field(default=None, description="可选；无导入批次时创建独立手工来源，不强制先导入旧档")
    shop_id: Identifier
    employee_id: Identifier
    date: IsoDate
    slot: ShiftKey
    modules: LegacyModules
    checked_modules: dict[str, list[bool]] = Field(default_factory=dict)
    rate_bp: RateBp
    ad_spend_cents: SafeCents
    formula_expr: str = Field(min_length=1, max_length=1000)
    note: str = Field(default="", max_length=2000)
    reason: M2Reason


class UpdateLegacyShiftRequest(CreateLegacyShiftRequest):
    version: Version


class ReconciliationMonth(ContractModel):
    month: YearMonth
    daily: int = Field(ge=0)
    shifts: int = Field(ge=0, description="按门店逐条统计的原始班次行。")
    schedules: int = Field(ge=0, description="按员工、日期、班次去重的排班数。")
    cross_shop_shifts: int = Field(ge=0, description="同一排班包含多个门店的组数。")
    adjustments: int = Field(ge=0)
    expenses: int = Field(ge=0)
    month_fees: int = Field(ge=0)
    negative_wages: int = Field(ge=0, description="旧公式测算工资小于零的原始班次行数。")


class ReconciliationResponse(ContractModel):
    import_id: Identifier
    status: Literal["not_run", "passed", "failed"]
    months: list[ReconciliationMonth] = Field(
        description="按首次导入批次统计未作废来源的当前版本，按月份升序排列。统计本身不代表对账通过。"
    )
    compared_shifts: int = 0
    compared_employee_months: int = 0
    compared_shop_months: int = 0
    difference_count: int = 0
    message: str
    details: list[dict[str, Any]] = Field(default_factory=list)

