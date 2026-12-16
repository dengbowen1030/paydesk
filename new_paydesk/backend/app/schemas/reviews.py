"""M4 manager review contracts with integer-cent history boundaries."""
from enum import StrEnum
from typing import Annotated, Any, Self

from pydantic import AfterValidator, Field, StringConstraints, model_validator

from .business import BusinessEntryItem
from .common import Cents, ContractModel, Identifier, Version
from .finance import SafeSignedCents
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
    REJECT = "reject"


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


class ReviewExtraItem(ContractModel):
    name: Annotated[str, StringConstraints(strict=True, strip_whitespace=True, min_length=1, max_length=50)] = Field(
        description="额外项目类型名，去除首尾空白后须为 1 到 50 个字符。")
    amount_cents: SafeSignedCents


class ReviewAmountParts(ContractModel):
    """Old reviews only have totals. An absent breakdown never means zero."""
    start_shipped_cents: Cents | None = None
    start_traded_cents: Cents | None = None
    start_extra_cents: SignedCents | None = Field(default=None, description="上班额外金额，整数分，可正可负，留空按零参与合计。")
    start_extra_items: list[ReviewExtraItem] = Field(default_factory=list, description="上班新增额外项目，按录入顺序保存。显式传空数组清除。")
    end_shipped_cents: Cents | None = None
    end_traded_cents: Cents | None = None
    end_extra_cents: SignedCents | None = Field(default=None, description="下班额外金额，整数分，可正可负，留空按零参与合计。")
    end_extra_items: list[ReviewExtraItem] = Field(default_factory=list, description="下班新增额外项目，按录入顺序保存。显式传空数组清除。")


class ReviewShopItem(ReviewAmountParts):
    shop_id: Identifier
    shop_name: str
    proofs: list[ProofItem]
    current_proof_versions: dict[ProofPhase, int]
    recorded_proof_versions: dict[ProofPhase, int]
    proof_changed_since_review: bool
    start_cents: SignedCents | None
    end_cents: SignedCents | None
    commute_diff_cents: SignedCents | None
    status: ShopReviewStatus
    version: int = Field(ge=0)
    updated_at: IsoTimestamp | None
    history: list[ReviewEventItem]


class ReviewBusinessItem(BusinessEntryItem):
    is_attributed_to_shift: bool = Field(description="本班是否负责核对。普通业务按计薪目标班次，换号调薪按提交班次。")
    review_history: list[ReviewEventItem]


class ReviewShopSummaryItem(ContractModel):
    shop_id: Identifier
    checked: bool = Field(description="本店上下班凭证已按当前版本核对，且计薪归属本班本店的业务全部通过。")
    needs_resubmit: bool = Field(description="有计薪归属本班本店的业务已退回，等待重交。")


class ReviewShiftSummaryItem(ContractModel):
    shift: ManagerScheduleItem
    ready: bool
    checked_shop_count: int = Field(ge=0)
    total_shop_count: int = Field(ge=0)
    pending_business_count: int = Field(ge=0)
    confirmed_business_count: int = Field(ge=0)
    shop_statuses: list[ReviewShopSummaryItem] = Field(default_factory=list)


class ReviewOverviewResponse(ContractModel):
    date: IsoDate
    today_beijing: IsoDate
    items: list[ReviewShiftSummaryItem]


class ShiftReviewDetailResponse(ContractModel):
    shift: ManagerScheduleItem
    ready: bool
    shops: list[ReviewShopItem]
    business_entries: list[ReviewBusinessItem]


class SaveShopReviewRequest(ReviewAmountParts):
    action: ShopReviewAction
    version: int = Field(strict=True, ge=0)
    start_cents: SignedCents | None = None
    end_cents: SignedCents | None = None
    proof_versions: dict[ProofPhase, Annotated[int, Field(strict=True, ge=1)]]
    reason: M2Reason

    @model_validator(mode="after")
    def confirm_requires_amounts(self) -> Self:
        for phase in ("start", "end"):
            shipped = getattr(self, phase + "_shipped_cents")
            traded = getattr(self, phase + "_traded_cents")
            extra = getattr(self, phase + "_extra_cents")
            items = getattr(self, phase + "_extra_items")
            total = getattr(self, phase + "_cents")
            if shipped is None and traded is None and extra is None and not items:
                continue  # Legacy totals or a blank draft.
            if shipped is None or traded is None:
                if self.action == ShopReviewAction.CONFIRM or total is not None:
                    raise ValueError("发货和交易金额不完整，不能确认或提交合计")
                continue
            calculated = shipped + traded + (extra or 0) + sum(item.amount_cents for item in items)
            if total is not None and total != calculated:
                raise ValueError("凭证合计与发货、交易、额外金额之和不一致")
            setattr(self, phase + "_cents", calculated)
        if self.action == ShopReviewAction.CONFIRM and (self.start_cents is None or self.end_cents is None):
            raise ValueError("确认核对须填写上下班两个金额")
        return self


class ReviewBusinessEntryRequest(ContractModel):
    action: BusinessReviewAction
    version: Version
    reason: M2Reason


class ReviewBusinessEntryResponse(ContractModel):
    entry: ReviewBusinessItem
