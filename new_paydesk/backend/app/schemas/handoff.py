"""M3 workspace and records contracts with role-safe schedule projections."""
from typing import Annotated, Literal, Self

from pydantic import Field, model_validator

from .business import BusinessEntryItem
from .common import ContractModel, Identifier, ShopStatus
from .m3_common import ShiftBrief  # Re-export the shared, strictly redacted projection.
from .proofs import ProofItem
from .schedules import EmployeeScheduleItem, IsoDate, IsoTimestamp, ManagerScheduleItem, ShopIds


class RecentWindowMember(ContractModel):
    employee_id: Identifier
    employee_name: str
    position: int = Field(strict=True, ge=1, le=4)


class EmployeeShopWindowItem(ContractModel):
    shop_id: Identifier
    shop_name: str
    shop_status: ShopStatus
    in_recent_window: bool
    recent_employees: list[RecentWindowMember] = Field(max_length=4, deprecated=True, description="兼容字段，始终为空；不参与授权")

    @model_validator(mode="after")
    def hide_unauthorized_members(self) -> Self:
        if not self.in_recent_window and self.recent_employees:
            raise ValueError("未授权分店不得返回近期员工名单")
        return self


class ManagerShopWindowItem(ContractModel):
    shop_id: Identifier
    shop_name: str
    shop_status: ShopStatus
    in_recent_window: Literal[True]
    recent_employees: list[RecentWindowMember] = Field(max_length=4, deprecated=True, description="兼容字段，始终为空")


class EmployeeHandoffShiftItem(EmployeeScheduleItem):
    started_shop_ids: list[Identifier] = Field(description="只读取 work_entries 的真实打卡店铺。")
    can_start_work: bool = Field(description="当前在班次时段内，且至少一家未上班的在营门店已提交本班上班凭证。")


class ManagerHandoffShiftItem(ManagerScheduleItem):
    started_shop_ids: list[Identifier]
    can_start_work: Literal[False]


class EmployeeHandoffWorkspaceResponse(ContractModel):
    role: Literal["employee"]
    server_now_epoch_ms: int = Field(strict=True, ge=0)
    server_now_iso: IsoTimestamp
    today_beijing: IsoDate
    shifts: list[EmployeeHandoffShiftItem]
    window_shops: list[EmployeeShopWindowItem]


class ManagerHandoffWorkspaceResponse(ContractModel):
    role: Literal["manager"]
    server_now_epoch_ms: int = Field(strict=True, ge=0)
    server_now_iso: IsoTimestamp
    today_beijing: IsoDate
    shifts: list[ManagerHandoffShiftItem]
    window_shops: list[ManagerShopWindowItem]


class WorkCheckInRequest(ContractModel):
    shift_id: Identifier
    shop_ids: ShopIds


class WorkCheckInResponse(ContractModel):
    shift: EmployeeScheduleItem
    checked_in_shop_ids: list[Identifier]
    window_shop_ids: list[Identifier]


class WorkCheckOutRequest(ContractModel):
    shift_id: Identifier
    shop_ids: ShopIds


class WorkCheckOutResponse(ContractModel):
    shift: EmployeeScheduleItem
    checked_out_shop_ids: list[Identifier] = Field(description="该班全部已下班门店，按排班顺序排列。")


class HandoffShiftBundle(ContractModel):
    shift: EmployeeScheduleItem
    proofs: list[ProofItem]
    business_entries: list[BusinessEntryItem]
    can_open_shift_details: bool


class EmployeeHandoffRecordsResponse(ContractModel):
    role: Literal["employee"]
    date: IsoDate
    server_now_epoch_ms: int = Field(strict=True, ge=0)
    window_shop_ids: list[Identifier]
    window_shops: list[EmployeeShopWindowItem]
    bundles: list[HandoffShiftBundle]


class ManagerHandoffRecordsResponse(ContractModel):
    role: Literal["manager"]
    date: IsoDate
    server_now_epoch_ms: int = Field(strict=True, ge=0)
    window_shop_ids: list[Identifier]
    window_shops: list[ManagerShopWindowItem]
    bundles: list[HandoffShiftBundle]


HandoffWorkspaceResponse = Annotated[EmployeeHandoffWorkspaceResponse | ManagerHandoffWorkspaceResponse, Field(discriminator="role")]
HandoffRecordsResponse = Annotated[EmployeeHandoffRecordsResponse | ManagerHandoffRecordsResponse, Field(discriminator="role")]
