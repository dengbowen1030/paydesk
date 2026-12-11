"""M3 proof contracts: protected image metadata and atomic per-shop submissions."""
from enum import StrEnum
from typing import Any, Literal, Self

from pydantic import Field, model_validator

from .common import ContractModel, Identifier, SettingsVersion, Version
from .schedules import EmployeeScheduleItem, IsoTimestamp


class ProofPhase(StrEnum):
    START = "start"
    END = "end"


class ReviewCheckStatus(StrEnum):
    PENDING = "pending"
    CONFIRMED = "confirmed"


class UploadedFileResponse(ContractModel):
    file_id: Identifier
    content_type: Literal["image/png", "image/jpeg", "image/webp"]
    size_bytes: int = Field(strict=True, ge=1, le=8_388_608)
    content_hash: str = Field(pattern=r"^[0-9a-fA-F]{64}$", description="原始图片字节的 SHA-256 十六进制摘要。")


class ProofVersionItem(ContractModel):
    actor_name: str
    reason: str
    created_at: IsoTimestamp
    before: dict[str, Any] | None
    after: dict[str, Any]


class ProofItem(ContractModel):
    id: Identifier
    shift_id: Identifier
    shop_id: Identifier
    shop_name: str
    phase: ProofPhase
    submitter_id: Identifier
    submitter_name: str
    main_file_id: Identifier
    extra_file_ids: list[Identifier] = Field(max_length=3)
    note: str
    first_submitted_at: IsoTimestamp = Field(description="首次提交时间，后续修改不得重置。")
    edit_expires_at: IsoTimestamp = Field(description="首次提交后 24 小时；到期后员工不可修改。")
    updated_at: IsoTimestamp
    version: Version
    checked_status: ReviewCheckStatus
    can_edit: bool
    history: list[ProofVersionItem]


class ShiftProofsResponse(ContractModel):
    shift: EmployeeScheduleItem
    server_now_epoch_ms: int = Field(strict=True, ge=0)
    items: list[ProofItem]


class SaveProofShopItem(ContractModel):
    shop_id: Identifier
    version: SettingsVersion = Field(description="0 表示首次提交，>=1 表示修改已有凭证。")
    main_file_id: Identifier
    extra_file_ids: list[Identifier] = Field(max_length=3, json_schema_extra={"uniqueItems": True})
    note: str = Field(default="", max_length=2000)
    reason: str = Field(default="", max_length=500, description="version >= 1 时必填且不得全为空白。")

    @model_validator(mode="after")
    def distinct_files_and_edit_reason(self) -> Self:
        files = [self.main_file_id, *self.extra_file_ids]
        if len(files) != len(set(files)):
            raise ValueError("主图与补图不可重复")
        if self.version >= 1 and not self.reason.strip():
            raise ValueError("修改凭证必须填写原因")
        return self


class SaveProofBatchRequest(ContractModel):
    shift_id: Identifier
    phase: ProofPhase
    items: list[SaveProofShopItem] = Field(min_length=1, max_length=50, description="同班同阶段各店凭证，店铺不可重复；整批原子保存。")

    @model_validator(mode="after")
    def distinct_shops(self) -> Self:
        if len({item.shop_id for item in self.items}) != len(self.items):
            raise ValueError("批量凭证店铺不可重复")
        return self


class SaveProofBatchResponse(ContractModel):
    proofs: list[ProofItem]
