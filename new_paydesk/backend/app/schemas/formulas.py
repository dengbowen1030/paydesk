"""M4 immutable formulas and stateless preview contracts."""
from enum import StrEnum
from typing import Annotated, Any, Literal

from pydantic import Field, field_validator

from .common import Cents, ContractModel, Identifier, RateBp
from .schedules import IsoTimestamp, M2Reason, SignedCents


class FormulaStatus(StrEnum):
    ACTIVE = "active"
    ARCHIVED = "archived"


class FormulaRoundingMode(StrEnum):
    ROUND_HALF_UP = "ROUND_HALF_UP"
    LEGACY_JS_ROUND = "LEGACY_JS_ROUND"


class FormulaVariableDoc(ContractModel):
    key: str
    aliases: list[str]
    label: str
    unit_description: str


class FormulaFunctionDoc(ContractModel):
    name: str
    signature: str
    description: str


class FormulaEventItem(ContractModel):
    id: int
    action: Literal["create", "clone", "set_default", "archive"]
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    before: dict[str, Any] | None
    after: dict[str, Any]


class FormulaItem(ContractModel):
    id: Identifier
    version: int = Field(ge=1)
    name: str
    expr: str
    note: str
    status: FormulaStatus
    is_default: bool
    parent_formula_id: Identifier | None
    created_by: Identifier | None
    created_by_name: str | None
    created_at: IsoTimestamp
    archived_at: IsoTimestamp | None


class FormulasListResponse(ContractModel):
    default_formula_id: Identifier
    items: list[FormulaItem]
    events: list[FormulaEventItem]
    supported_variables: list[FormulaVariableDoc]
    supported_functions: list[FormulaFunctionDoc]


class CreateFormulaRequest(ContractModel):
    name: Annotated[str, Field(min_length=1, max_length=80)]
    expr: Annotated[str, Field(min_length=1, max_length=1000)]
    note: Annotated[str, Field(max_length=2000)] = ""
    parent_formula_id: Identifier | None = None
    set_as_default: bool = False
    reason: M2Reason

    @field_validator("name", "expr", mode="before")
    @classmethod
    def strip_formula_text(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value


class FormulaActionRequest(ContractModel):
    reason: M2Reason


class FormulaMutationResponse(ContractModel):
    formula: FormulaItem
    default_formula_id: Identifier


class FormulaPreviewVariables(ContractModel):
    commute_cents: SignedCents = 0
    refund_cents: Cents = 0
    transfer_cents: Cents = 0
    commission_cents: Cents = 0
    deposit_cents: Cents = 0
    cost_cents: Cents = 0
    after_sales_cents: Cents = 0
    rate_bp: RateBp = 7000
    ad_spend_cents: Cents = 0


class EvaluateFormulaRequest(ContractModel):
    expr: Annotated[str, Field(min_length=1, max_length=1000)]
    rounding_mode: FormulaRoundingMode = FormulaRoundingMode.ROUND_HALF_UP
    variables: FormulaPreviewVariables = Field(default_factory=FormulaPreviewVariables)


class EvaluateFormulaResponse(ContractModel):
    valid: Literal[True] = True
    rounding_mode: FormulaRoundingMode
    normalized_variables: dict[str, str] = Field(description="规范化变量的精确 Decimal 字符串，金额单位为元。")
    unrounded_yuan: str = Field(description="舍入前精确 Decimal 元字符串，禁止 JSON 浮点数。")
    amount_cents: SignedCents
