"""Employee self-service withdrawal, transfer and swap public contracts."""
from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import AwareDatetime, Field, model_validator

from .common import ContractModel, Identifier, Version
from .schedules import EmployeeScheduleItem, M2Reason, ShopIds


class ShiftChangeKind(StrEnum):
    WITHDRAW = "withdraw"
    TRANSFER = "transfer"
    SWAP = "swap"


class ShiftChangeStatus(StrEnum):
    PENDING = "pending"
    COMPLETED = "completed"
    REJECTED = "rejected"
    CANCELLED = "cancelled"
    INVALID = "invalid"


class CreateShiftChangeRequest(ContractModel):
    kind: ShiftChangeKind = Field(description="withdraw 即时退班；transfer 转给同事；swap 与同事交换店铺班次。")
    source_id: Identifier = Field(description="本人原排班 ID。")
    source_version: Version = Field(description="读取原排班时的版本；发起时不匹配返回 VERSION_CONFLICT。")
    shop_ids: ShopIds = Field(description="从原排班退出或转出的 1..100 家店铺，不重复。")
    recipient_id: Identifier | None = Field(default=None, description="转/换班时必填接收同事 ID；退班时须省略或为 null。")
    target_id: Identifier | None = Field(default=None, description="换班时必填对方排班 ID，不能与 sourceId 相同；其他类型须省略或为 null。")
    target_version: Version | None = Field(default=None, description="换班时必填对方排班版本；其他类型须省略或为 null。")
    target_shop_ids: ShopIds | None = Field(default=None, description="换班时必填对方转出的 1..100 家店铺；其他类型须省略或为 null。")
    reason: M2Reason

    @model_validator(mode="after")
    def fields_match_kind(self) -> Self:
        target_fields = (self.target_id, self.target_version, self.target_shop_ids)
        if self.kind == ShiftChangeKind.WITHDRAW:
            if self.recipient_id is not None or any(value is not None for value in target_fields):
                raise ValueError("退班不接受接收人或对方班次")
        elif self.recipient_id is None:
            raise ValueError("转班和换班必须指定接收同事")
        if self.kind == ShiftChangeKind.TRANSFER and any(value is not None for value in target_fields):
            raise ValueError("转班不接受对方班次")
        if self.kind == ShiftChangeKind.SWAP:
            if any(value is None for value in target_fields):
                raise ValueError("换班必须提供对方班次、版本与店铺")
            if self.target_id == self.source_id:
                raise ValueError("换班双方不能是同一条排班")
        return self


class RespondShiftChangeRequest(ContractModel):
    version: Version = Field(description="客户端最后读取的申请版本，不是排班版本；不匹配返回 VERSION_CONFLICT。")
    reason: M2Reason


class ColleagueSummary(ContractModel):
    id: Identifier = Field(description="可接班的 approved 员工 ID。")
    name: str = Field(description="员工显示姓名；不包含账号或薪资信息。", examples=["张三"])


class ShiftChangeEventItem(ContractModel):
    id: int = Field(strict=True, ge=1, description="申请事件递增 ID。", examples=[1])
    actor_id: Identifier = Field(description="事件操作者 ID。")
    actor_name: str = Field(description="事件操作者姓名。", examples=["张三"])
    action: Literal["create", "cancel", "accept", "reject", "invalid", "applied"] = Field(description="发起、撤回、同意、拒绝、失效或排班变更事件。")
    reason: str = Field(description="事件原因；仅含可见操作说明。", examples=["调整安排"])
    created_at: AwareDatetime = Field(description="含时区的 ISO8601 事件时间。", examples=["2026-12-01T08:00:00+08:00"])


class ShiftChangeItem(ContractModel):
    id: Identifier = Field(description="退转换班申请 ID。")
    kind: ShiftChangeKind = Field(description="申请类型。")
    applicant_id: Identifier = Field(description="发起员工 ID。")
    applicant_name: str = Field(description="发起员工姓名。", examples=["张三"])
    recipient_id: Identifier | None = Field(description="接收员工 ID；退班为 null。")
    recipient_name: str | None = Field(description="接收员工姓名；退班为 null。", examples=["李四", None])
    source: EmployeeScheduleItem = Field(description="发起时原排班快照；裁剪工资、历史摘要等敏感字段。")
    target: EmployeeScheduleItem | None = Field(description="发起时对方排班快照；仅换班存在，裁剪所有敏感字段。")
    shop_ids: ShopIds = Field(description="申请退出或转出的原排班店铺。")
    target_shop_ids: list[Identifier] = Field(max_length=100, description="换班时对方转出的店铺；退班和转班为空列表。")
    status: ShiftChangeStatus = Field(description="pending 待确认；completed 完成；rejected 拒绝；cancelled 撤回；invalid 复核失效。")
    reason: str = Field(description="发起原因。", examples=["调整安排"])
    response_reason: str | None = Field(description="处理原因；尚未处理为 null。", examples=[None, "同意调班"])
    stale_reason: str | None = Field(description="当前排班已变化或不可用的具体原因；仍满足条件时为 null。", examples=[None, "原班次已到开班时间"])
    version: Version
    created_at: AwareDatetime = Field(description="含时区的 ISO8601 发起时间。", examples=["2026-12-01T08:00:00+08:00"])
    resolved_at: AwareDatetime | None = Field(description="含时区的 ISO8601 处理时间；pending 为 null。", examples=[None])
    events: list[ShiftChangeEventItem] = Field(description="与当前申请关联的流转事件，按 id 正序；无工资或内部审计摘要。")


class EmployeeShiftChangesResponse(ContractModel):
    role: Literal["employee"] = Field(description="员工响应判别字段。", examples=["employee"])
    server_now_epoch_ms: int = Field(strict=True, ge=0, description="服务器当前 Unix 毫秒时间。", examples=[1796083200000])
    items: list[ShiftChangeItem] = Field(description="仅本人发起或本人接收的申请与流转事件。")
    my_eligible_shifts: list[EmployeeScheduleItem] = Field(description="本人当前可发起退转换班的有效排班，不含工资。")
    colleagues: list[ColleagueSummary] = Field(description="可接班同事，仅包含 id/name。")


class ManagerShiftChangesResponse(ContractModel):
    role: Literal["manager"] = Field(description="店长响应判别字段。", examples=["manager"])
    server_now_epoch_ms: int = Field(strict=True, ge=0, description="服务器当前 Unix 毫秒时间。", examples=[1796083200000])
    items: list[ShiftChangeItem] = Field(description="全店全部申请与流转事件；仅只读，无员工操作辅助列表。")


ShiftChangesResponse = Annotated[EmployeeShiftChangesResponse | ManagerShiftChangesResponse, Field(discriminator="role")]


class ColleagueEligibleShiftsResponse(ContractModel):
    items: list[EmployeeScheduleItem] = Field(description="指定同事当前可换班的有效排班，仅用于换班选择，不包含工资或内部摘要。")


class ShiftChangeMutationResponse(ContractModel):
    request: ShiftChangeItem = Field(description="最新申请；accept 复核失效时仍返回 200 和已持久化的 status=invalid。")
