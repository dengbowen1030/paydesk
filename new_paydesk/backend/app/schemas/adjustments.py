"""M4 daily bonuses and deductions with immutable employee-name snapshots."""
from enum import StrEnum
from typing import Any, Literal

from pydantic import Field

from .business import PositiveCents
from .common import Cents, ContractModel, Identifier, Version
from .m4_common import YearMonth
from .schedules import IsoDate, IsoTimestamp, M2Reason, SignedCents


class AdjustmentType(StrEnum):
    COMPLAINT_DEDUCTION = "客诉/问题扣款"
    ATTENDANCE_BONUS = "全勤/绩效奖金"
    NIGHT_SUBSIDY = "夜班/加班补贴"
    TEMPORARY = "临时奖惩"


class AdjustmentNature(StrEnum):
    BONUS = "bonus"
    DEDUCTION = "deduction"


class AdjustmentEventItem(ContractModel):
    id: int
    action: Literal["create", "update", "void"]
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    before: dict[str, Any] | None
    after: dict[str, Any]


class AdjustmentItem(ContractModel):
    id: Identifier
    shop_id: Identifier
    shop_name: str
    employee_id: Identifier
    employee_name: str
    emp_name_snapshot: str
    date: IsoDate
    month: YearMonth
    type: AdjustmentType
    nature: AdjustmentNature
    amount_cents: PositiveCents
    signed_amount_cents: SignedCents = Field(description="bonus 为正 amountCents，deduction 为负 amountCents。")
    note: str
    is_historical: bool
    legacy_locked: bool
    can_modify: bool = Field(
        json_schema_extra={"readOnly": True},
        description="当前记录是否允许修订或作废。已作废、无关联来源的历史锁定记录均不可修改。",
    )
    version: Version
    voided: bool
    voided_at: IsoTimestamp | None
    actor_name: str
    created_at: IsoTimestamp
    updated_at: IsoTimestamp
    history: list[AdjustmentEventItem]


class AdjustmentsSummary(ContractModel):
    active_bonus_cents: Cents
    active_deduction_cents: Cents
    net_adjustment_cents: SignedCents
    active_count: int = Field(ge=0)
    voided_count: int = Field(ge=0)


class AdjustmentsListResponse(ContractModel):
    items: list[AdjustmentItem]
    summary: AdjustmentsSummary


class CreateAdjustmentRequest(ContractModel):
    shop_id: Identifier
    employee_id: Identifier
    date: IsoDate
    type: AdjustmentType
    nature: AdjustmentNature
    amount_cents: PositiveCents
    note: str = Field(default="", max_length=2000)
    reason: M2Reason


class UpdateAdjustmentRequest(CreateAdjustmentRequest):
    version: Version


class VoidAdjustmentRequest(ContractModel):
    version: Version
    reason: M2Reason


class AdjustmentMutationResponse(ContractModel):
    adjustment: AdjustmentItem
