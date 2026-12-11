"""M4 manager review contracts with integer-cent history boundaries."""
from enum import StrEnum
from typing import Annotated, Any, Self

from pydantic import AfterValidator, Field, model_validator

from .business import BusinessEntryItem
from .common import Cents, ContractModel, Identifier, Version
from .proofs import ProofItem, ProofPhase
from .schedules import IsoDate, IsoTimestamp, M2Reason, ManagerScheduleItem, SignedCents


class ShopReviewStatus(StrEnum):
    PENDING = "pending"
    CHECKED = "checked"


class ShopReviewAction(StrEnum):
    DRAFT = "draft"
    CONFIRM = "confirm"


class BusinessReviewAction(StrEnum):
    CONFIRM = "confirm"
    RESET = "reset"


def safe_review_history(value: dict[str, Any]) -> dict[str, Any]:
    """Legacy events must be projected to cents by the service before response validation."""
    pending = [value]
    forbidden = {"startAmount", "endAmount", "amount", "ratePercent", "adAmount"}
    while pending:
        item = pending.pop()
        if isinstance(item, dict):
            if forbidden.intersection(item):
                raise ValueError("核对历史须先转换为整数分，不能返回旧金额字段")
            for key, number in item.items():
                if isinstance(key, str) and key.endswith(("Cents", "Bp")) and number is not None and type(number) is not int:
                    raise ValueError("核对历史金额与比例必须为整数")
            pending.extend(item.values())
        elif isinstance(item, list):
            pending.extend(item)
    return value


ReviewHistorySnapshot = Annotated[
    dict[str, Any],
    AfterValidator(safe_review_history),
    Field(description="结构化核对历史；旧金额字段必须先投影为整数分字段，禁止直接返回旧元金额。"),
]


class ReviewEventItem(ContractModel):
    id: int
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    before: ReviewHistorySnapshot | None
    after: ReviewHistorySnapshot


class ReviewShopItem(ContractModel):
    shop_id: Identifier
    shop_name: str
    proofs: list[ProofItem]
    current_proof_versions: dict[ProofPhase, int]
    recorded_proof_versions: dict[ProofPhase, int]
    proof_changed_since_review: bool
    start_cents: Cents | None
    end_cents: Cents | None
    commute_diff_cents: SignedCents | None
    status: ShopReviewStatus
    version: int = Field(ge=0)
    updated_at: IsoTimestamp | None
    history: list[ReviewEventItem]


class ReviewBusinessItem(BusinessEntryItem):
    is_attributed_to_shift: bool
    review_history: list[ReviewEventItem]


class ReviewShiftSummaryItem(ContractModel):
    shift: ManagerScheduleItem
    ready: bool
    checked_shop_count: int = Field(ge=0)
    total_shop_count: int = Field(ge=0)
    pending_business_count: int = Field(ge=0)
    confirmed_business_count: int = Field(ge=0)


class ReviewOverviewResponse(ContractModel):
    date: IsoDate
    today_beijing: IsoDate
    items: list[ReviewShiftSummaryItem]


class ShiftReviewDetailResponse(ContractModel):
    shift: ManagerScheduleItem
    ready: bool
    shops: list[ReviewShopItem]
    business_entries: list[ReviewBusinessItem]


class SaveShopReviewRequest(ContractModel):
    action: ShopReviewAction
    version: int = Field(strict=True, ge=0)
    start_cents: Cents | None = None
    end_cents: Cents | None = None
    proof_versions: dict[ProofPhase, Annotated[int, Field(strict=True, ge=1)]]
    reason: M2Reason

    @model_validator(mode="after")
    def confirm_requires_amounts(self) -> Self:
        if self.action == ShopReviewAction.CONFIRM and (self.start_cents is None or self.end_cents is None):
            raise ValueError("确认核对须填写上下班两个金额")
        return self


class ReviewBusinessEntryRequest(ContractModel):
    action: BusinessReviewAction
    version: Version
    reason: M2Reason


class ReviewBusinessEntryResponse(ContractModel):
    entry: ReviewBusinessItem
