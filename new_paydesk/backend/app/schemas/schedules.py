"""M2 schedule contracts; employee models have no wage or source fields."""
from datetime import date as calendar_date, datetime
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, Field, model_validator

from .common import ContractModel, Identifier, ShiftKey, Version


def valid_iso_date(value: str) -> str:
    if calendar_date.fromisoformat(value).isoformat() != value:
        raise ValueError("日期必须为 YYYY-MM-DD")
    return value


def nonblank_reason(value: str) -> str:
    if not value.strip():
        raise ValueError("原因不能为空白")
    return value


def unique_shop_ids(value: list[str]) -> list[str]:
    if len(set(value)) != len(value):
        raise ValueError("店铺不可重复")
    return value


def aware_iso_timestamp(value: str) -> str:
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise ValueError("时间戳必须包含时区")
    return value


IsoDate = Annotated[str, Field(pattern=r"^\d{4}-\d{2}-\d{2}$", description="有效公历日期 YYYY-MM-DD，按北京时间解释。", examples=["2026-12-01"], json_schema_extra={"format": "date"}), AfterValidator(valid_iso_date)]
M2Reason = Annotated[str, Field(min_length=1, max_length=500, description="必填操作原因，1~500 字，不能全为空白；原文留痕。", examples=["调整值班安排"]), AfterValidator(nonblank_reason)]
ShopIds = Annotated[list[Identifier], Field(min_length=1, max_length=100, description="1~100 个不重复的店铺标识，保留请求顺序。", examples=[["shop-1", "shop-2"]], json_schema_extra={"uniqueItems": True}), AfterValidator(unique_shop_ids)]
IsoTimestamp = Annotated[str, Field(pattern=r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$", description="包含时区的 ISO8601 时间戳。", examples=["2026-12-01T06:00:00+08:00"], json_schema_extra={"format": "date-time"}), AfterValidator(aware_iso_timestamp)]
SignedCents = Annotated[int, Field(strict=True, ge=-9223372036854775808, le=9223372036854775807, description="整数分，可为负数；禁止浮点或字符串金额。", examples=[12500])]


class ShopCheckinItem(ContractModel):
    shop_id: Identifier
    shop_name: str = Field(description="店铺名称，与排班 shopIds 顺序逐店对应。", examples=["一店"])
    checked_in: bool = Field(description="仅由 work_entries 对应 shift_id/shop_id 真实记录决定；历史排班固定 false。", examples=[False])
    entered_at: IsoTimestamp | None = Field(description="work_entries.entered_at 转为 ISO8601；未打卡或历史排班为 null。", examples=[None])
    checked_out: bool = Field(default=False, description="仅本班本店下班打卡成功时为 true，提交凭证不会自动打卡。")
    exited_at: IsoTimestamp | None = Field(default=None, description="本班本店实际下班打卡时间，未打卡或历史排班为 null。")


class EmployeeScheduleItem(ContractModel):
    id: Identifier
    date: IsoDate
    slot: ShiftKey = Field(description="四个标准班次之一；凌晨班归属开始日期。", examples=["morning"])
    employee_id: Identifier
    employee_name: str = Field(description="排班员工姓名；历史排班使用冻结姓名。", examples=["张三"])
    shop_ids: list[Identifier] = Field(description="负责店铺标识；取消后的空班允许为空。", examples=[["shop-1"]])
    shop_names: list[str] = Field(description="与 shopIds 同顺序的店铺名称。", examples=[["一店"]])
    status: Literal["active", "cancelled", "historical"] = Field(description="有效、已取消或历史投影排班。", examples=["active"])
    is_historical: bool = Field(description="是否为 history_roster 的只读历史投影。", examples=[False])
    version: Version | None = Field(description="日常排班乐观锁版本；历史投影为 null。", examples=[1])
    work_started: bool = Field(description="排班防改派/防取消锁定标志，可由打卡、上传凭证或代录业务触发；严禁前端将其当作已打卡上班展示。", examples=[False])
    shop_checkins: list[ShopCheckinItem] = Field(description="直接读取 work_entries，按 shopIds 顺序逐店返回；历史排班固定 checkedIn=false、enteredAt=null。", examples=[[{"shopId": "shop-1", "shopName": "一店", "checkedIn": False, "enteredAt": None}]])
    starts_at: IsoTimestamp
    ends_at: IsoTimestamp


class ShiftWageDisplay(ContractModel):
    booking_shop_id: Identifier
    amount_cents: SignedCents
    stale: bool = Field(description="该工资展示快照是否已过期。", examples=[False])


class ManagerScheduleItem(EmployeeScheduleItem):
    historical_completion_status: Literal["unknown"] | None = None
    historical_publication_status: Literal["unknown"] | None = None
    historical_payment_status: Literal["unknown"] | None = None
    historical_incomplete_count: int = Field(default=0, ge=0)
    historical_future_count: int = Field(default=0, ge=0)
    wage_display: ShiftWageDisplay | None = Field(default=None, description="店长可见的记账工资展示；尚无快照为 null。", examples=[None])
    history_digest: str | None = Field(default=None, description="历史来源摘要，仅店长可见。", examples=[None])
    legacy_employee_id: str | None = Field(default=None, description="历史来源员工标识，仅店长可见。", examples=[None])
    history_wages: dict[str, SignedCents | None] | None = Field(default=None, description="历史每店工资整数分，key 为店铺标识；未能计算为 null。", examples=[{"shop-1": 12500}])
    source_row_count: int | None = Field(default=None, strict=True, ge=0, description="合并前的历史来源行数，仅店长可见。", examples=[2])


class EmployeeSchedulesResponse(ContractModel):
    role: Literal["employee"] = Field(description="员工视图判别字段。", examples=["employee"])
    start_date: IsoDate
    end_date: IsoDate
    items: list[EmployeeScheduleItem] = Field(description="仅本人排班，硬裁剪工资及历史内部摘要。", examples=[[]])


class ManagerSchedulesResponse(ContractModel):
    role: Literal["manager"] = Field(description="店长视图判别字段。", examples=["manager"])
    start_date: IsoDate
    end_date: IsoDate
    items: list[ManagerScheduleItem] = Field(description="按店铺、员工和班次筛选的全店排班。", examples=[[]])


class EmployeeWeekScheduleResponse(EmployeeSchedulesResponse):
    """Monday through Sunday, active schedules merged with historical projections."""


class ManagerWeekScheduleResponse(ManagerSchedulesResponse):
    """Monday through Sunday, including manager-only wage and source fields."""


class ScheduleHistoryItem(ContractModel):
    id: int = Field(strict=True, ge=1, description="变更历史递增标识。", examples=[1])
    schedule_id: Identifier
    actor_id: Identifier
    actor_name: str = Field(description="执行该变更的操作人姓名。", examples=["店长"])
    action: str = Field(description="排班变更动作，如 create/update/cancel/withdraw/transfer/swap。", examples=["update"])
    reason: str = Field(description="当次操作留存原因。", examples=["调整值班安排"])
    before: EmployeeScheduleItem | None = Field(description="变更前排班快照；创建时 null。仅采用员工安全字段。", examples=[None])
    after: EmployeeScheduleItem = Field(description="变更后排班快照；仅采用员工安全字段。")
    created_at: IsoTimestamp


class ScheduleHistoryResponse(ContractModel):
    items: list[ScheduleHistoryItem] = Field(description="日期匹配 before 或 after 的变更，按 id 降序；员工仅可见涉及本人的记录。", examples=[[]])


class ScheduleCellRequest(ContractModel):
    date: IsoDate
    slot: ShiftKey
    shop_id: Identifier
    employee_id: Identifier | None
    previous_id: Identifier | None = None
    previous_version: Version | None = None
    reason: M2Reason | None = None

    @model_validator(mode="after")
    def validate_change(self) -> Self:
        if (self.previous_id is None) != (self.previous_version is None):
            raise ValueError("请选择有效的原排班")
        if self.employee_id is None and not (self.reason and self.previous_id):
            raise ValueError("取消班次须指定原排班和取消原因")
        if self.date == "9999-12-31" and self.slot == ShiftKey.OVERNIGHT:
            raise ValueError("凌晨班结束日期超出有效范围")
        return self


class ScheduleCellResult(ContractModel):
    published: bool
    notified: int


class ScheduleNotice(ContractModel):
    id: int
    date: IsoDate
    slot: ShiftKey
    shop_name: str
    kind: Literal["assigned", "removed"]
    created_at: IsoTimestamp
    read: bool


class ScheduleInbox(ContractModel):
    items: list[ScheduleNotice]
    unread: int


class CreateScheduleRequest(ContractModel):
    date: IsoDate
    slot: ShiftKey = Field(description="要安排的标准班次。", examples=["morning"])
    employee_id: Identifier
    shop_ids: ShopIds
    reason: M2Reason

    @model_validator(mode="after")
    def overnight_end_in_range(self) -> Self:
        if self.date == "9999-12-31" and self.slot == ShiftKey.OVERNIGHT:
            raise ValueError("凌晨班结束日期超出有效范围")
        return self


class UpdateScheduleRequest(CreateScheduleRequest):
    version: Version


class CancelScheduleRequest(ContractModel):
    version: Version
    reason: M2Reason


class ManagerScheduleResponse(ContractModel):
    schedule: ManagerScheduleItem = Field(description="创建、更新或取消后的店长排班视图。")


SchedulesResponse = Annotated[EmployeeSchedulesResponse | ManagerSchedulesResponse, Field(discriminator="role")]
WeekScheduleResponse = Annotated[EmployeeWeekScheduleResponse | ManagerWeekScheduleResponse, Field(discriminator="role")]


class PublicScheduleItem(ContractModel):
    id: Identifier
    date: IsoDate
    slot: ShiftKey
    employee_id: Identifier
    employee_name: str
    shop_ids: list[Identifier]
    shop_names: list[str]
    starts_at: IsoTimestamp
    ends_at: IsoTimestamp


class PublicWeekResponse(ContractModel):
    start_date: IsoDate
    end_date: IsoDate
    published: bool
    published_at: IsoTimestamp | None
    items: list[PublicScheduleItem]


class PublishWeekRequest(ContractModel):
    date: IsoDate
