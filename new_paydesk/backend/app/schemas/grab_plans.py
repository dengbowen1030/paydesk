"""Three-round grab contracts with distinct employee and manager projections."""
from datetime import date, datetime
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, AwareDatetime, Field, model_validator

from .common import ContractModel, Identifier, ShiftKey, Version
from .schedules import EmployeeScheduleItem, IsoDate, M2Reason, ShopIds


def valid_local_minute(value: str) -> str:
    datetime.fromisoformat(value)
    return value


LocalMinute = Annotated[
    str,
    Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$",
          description="北京时间（UTC+08:00），精确到分钟，格式 YYYY-MM-DDTHH:MM。",
          examples=["2026-12-01T10:00"]),
    AfterValidator(valid_local_minute),
]
Quota = Annotated[int, Field(strict=True, ge=0, le=1000, description="每轮每人可抢额度，整数 0..1000。", examples=[1])]
Capacity = Annotated[int, Field(strict=True, ge=0, le=1, description="单店单班最多一人，0 表示不开放。", examples=[1])]
Count = Annotated[int, Field(strict=True, ge=0, description="非负整数数量。", examples=[0])]


class GrabRound(ContractModel):
    opens: LocalMinute
    closes: LocalMinute
    quota: Quota

    @model_validator(mode="after")
    def ordered_window(self) -> Self:
        if self.opens >= self.closes:
            raise ValueError("每轮结束须晚于开始")
        return self


class GrabCellInput(ContractModel):
    date: IsoDate
    slot: ShiftKey = Field(description="开放名额的标准班次。", examples=["morning"])
    shop_id: Identifier = Field(description="开放名额的店铺 ID。")
    capacity: Capacity


class SaveGrabPlanRequest(ContractModel):
    name: str = Field(min_length=1, max_length=80, description="抢班计划名称，1..80 字，不接受全空白。", examples=["十二月第一周"])
    start_date: IsoDate = Field(description="排班范围首日，含当日。")
    end_date: IsoDate = Field(description="排班范围末日，含当日；范围共 1..31 天。")
    rounds: list[GrabRound] = Field(min_length=3, max_length=3, description="严格三轮，依次开放、不重叠，最后一轮不晚于排班首日 00:00 结束。")
    cells: list[GrabCellInput] = Field(min_length=1, max_length=2000, description="1..2000 个名额格；date/slot/shopId 组合不重复，日期须在计划范围内。")
    reason: M2Reason

    @model_validator(mode="after")
    def valid_plan(self) -> Self:
        if not self.name.strip():
            raise ValueError("计划名称不得为空白")
        start, end = date.fromisoformat(self.start_date), date.fromisoformat(self.end_date)
        if not 0 <= (end - start).days <= 30 or end == date.max:
            raise ValueError("排班范围须为 1..31 天，且须能表示凌晨班次结束日期")
        if any(current.opens < previous.closes for previous, current in zip(self.rounds, self.rounds[1:])):
            raise ValueError("三轮须依次开放且不能重叠")
        if self.rounds[-1].closes > self.start_date + "T00:00":
            raise ValueError("三轮须在排班范围开始前结束")
        keys = [(cell.date, cell.slot, cell.shop_id) for cell in self.cells]
        if len(set(keys)) != len(keys):
            raise ValueError("同店同日同班名额不能重复设置")
        if any(not self.start_date <= cell.date <= self.end_date for cell in self.cells):
            raise ValueError("名额日期必须在计划范围内")
        return self


class UpdateGrabPlanRequest(SaveGrabPlanRequest):
    version: Version


class CloseGrabPlanRequest(ContractModel):
    version: Version
    reason: M2Reason


class ClaimGrabShiftRequest(ContractModel):
    version: Version = Field(description="客户端最后读取的抢班计划版本；不匹配返回 VERSION_CONFLICT。")
    date: IsoDate
    slot: ShiftKey = Field(description="本次抢班的标准班次。", examples=["morning"])
    shop_ids: ShopIds = Field(description="本次新增负责的 1..100 家店铺，不能重复；任一店满整笔失败。")


class EmployeeGrabCell(GrabCellInput):
    shop_name: str = Field(description="店铺显示名称。", examples=["一店"])
    used: Count = Field(description="当前仍有效的店铺占位数。")
    remaining: Count = Field(description="当前剩余名额；不含已 retired 的占位。")
    mine: bool = Field(description="本人是否已占用此店铺班次。", examples=[False])
    shop_active: bool = Field(description="店铺当前是否在营；停用店铺不可抢。", examples=[True])


class GrabCellAssignee(ContractModel):
    employee_id: Identifier = Field(description="当前占位员工 ID，仅店长可见。")
    employee_name: str = Field(description="当前占位员工姓名。", examples=["张三"])
    round_number: Literal[1, 2, 3] = Field(description="该名额首次抢班轮次。", examples=[1])


class ManagerGrabCell(EmployeeGrabCell):
    assignees: list[GrabCellAssignee] = Field(description="当前有效占位名单，仅店长可见。")


class GrabEventItem(ContractModel):
    date: IsoDate | None = None
    slot: ShiftKey | None = None
    shop_ids: list[Identifier] | None = None
    id: int = Field(strict=True, ge=1, description="抢班事件递增 ID。", examples=[1])
    actor_id: Identifier = Field(description="操作者 ID。")
    actor_name: str = Field(description="操作者姓名。", examples=["张三"])
    action: Literal["create", "update", "close", "claim"] = Field(description="创建、修改、关闭计划或抢班事件。")
    reason: str = Field(description="事件操作原因；自动事件可为空。", examples=["准备排班"])
    created_at: AwareDatetime = Field(description="含时区的 ISO8601 事件时间。", examples=["2026-12-01T10:00:00+08:00"])


class GrabPlanBase(ContractModel):
    id: Identifier = Field(description="抢班计划 ID。")
    name: str = Field(description="抢班计划名称。", examples=["十二月第一周"])
    start_date: IsoDate = Field(description="排班范围首日。")
    end_date: IsoDate = Field(description="排班范围末日。")
    rounds: list[GrabRound] = Field(min_length=3, max_length=3, description="三轮北京时间窗口及每人额度，按轮次顺序返回。")
    version: Version
    closed: bool = Field(description="计划是否已被店长提前关闭。", examples=[False])
    current_round: Literal[1, 2, 3] | None = Field(description="当前开放轮次；已关闭或不在开放时段内为 null。", examples=[1, None])
    my_used_by_round: list[Count] = Field(min_length=3, max_length=3, description="仅当前登录者第 1、2、3 轮已用额度；跨店同班只扣首次成功轮次 1 份。", examples=[[1, 0, 0]])


class EmployeeGrabPlanItem(GrabPlanBase):
    cells: list[EmployeeGrabCell] = Field(description="员工安全视图；不包含他人名单与计划事件。")


class ManagerGrabPlanItem(GrabPlanBase):
    cells: list[ManagerGrabCell] = Field(description="店长视图；包含每格当前有效占位名单。")
    events: list[GrabEventItem] = Field(description="计划流转事件，按 id 倒序；仅店长可见。")


class EmployeeGrabPlansResponse(ContractModel):
    role: Literal["employee"] = Field(description="员工响应判别字段。", examples=["employee"])
    server_now_epoch_ms: int = Field(strict=True, ge=0, description="服务器当前 Unix 毫秒时间，用于校准倒计时。", examples=[1796083200000])
    server_now_iso: AwareDatetime = Field(description="与 serverNowEpochMs 对应的含时区 ISO8601 时间。", examples=["2026-12-01T08:00:00+08:00"])
    items: list[EmployeeGrabPlanItem] = Field(description="员工可见抢班计划，不返回他人记录。")


class ManagerGrabPlansResponse(ContractModel):
    role: Literal["manager"] = Field(description="店长响应判别字段。", examples=["manager"])
    server_now_epoch_ms: int = Field(strict=True, ge=0, description="服务器当前 Unix 毫秒时间。", examples=[1796083200000])
    server_now_iso: AwareDatetime = Field(description="与 serverNowEpochMs 对应的含时区 ISO8601 时间。", examples=["2026-12-01T08:00:00+08:00"])
    items: list[ManagerGrabPlanItem] = Field(description="店长可见全部计划与事件。")


GrabPlansResponse = Annotated[EmployeeGrabPlansResponse | ManagerGrabPlansResponse, Field(discriminator="role")]


class ManagerGrabPlanResponse(ContractModel):
    plan: ManagerGrabPlanItem = Field(description="创建、编辑或关闭后的最新计划。")


class ClaimGrabShiftResponse(ContractModel):
    schedule: EmployeeScheduleItem = Field(description="抢班后合并的本人排班，不含工资与历史内部摘要。")
    round_number: Literal[1, 2, 3] = Field(description="本次成功抢班时的开放轮次；跨轮加店不重复扣额。", examples=[1])
