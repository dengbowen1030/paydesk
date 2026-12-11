"""Public time and read-only built-in shift-slot contracts."""
from typing import Literal

from pydantic import AwareDatetime, Field

from .common import ContractModel, ShiftKey


class TimeResponse(ContractModel):
    iso8601: AwareDatetime = Field(description="服务端北京时间，ISO8601 且偏移为 +08:00。", examples=["2026-11-30T08:00:00+08:00"])
    epoch_ms: int = Field(strict=True, ge=0, description="与 iso8601 表示同一瞬间的 Unix 毫秒时间戳。", examples=[1795996800000])
    tz: Literal["Asia/Shanghai"] = Field(description="北京时间 IANA 时区标识。", examples=["Asia/Shanghai"])


class ShiftSlot(ContractModel):
    key: ShiftKey = Field(description="内置班次键，不支持增删改。", examples=["overnight"])
    name: str = Field(description="班次显示名称。", examples=["凌晨班"])
    start: str = Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$", description="北京时间开始时刻 HH:MM。", examples=["23:00"])
    end: str = Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$", description="北京时间结束时刻 HH:MM。", examples=["06:00"])
    crosses_midnight: bool = Field(description="是否跨零点；跨零点班次归属开始日期。", examples=[True])


class ShiftSlotsResponse(ContractModel):
    items: list[ShiftSlot] = Field(min_length=4, max_length=4, description="按 morning/afternoon/evening/overnight 顺序返回 4 个标准班次。", examples=[[
        {"key": "morning", "name": "早班", "start": "06:00", "end": "13:00", "crossesMidnight": False},
        {"key": "afternoon", "name": "下午班", "start": "13:00", "end": "18:00", "crossesMidnight": False},
        {"key": "evening", "name": "晚班", "start": "18:00", "end": "23:00", "crossesMidnight": False},
        {"key": "overnight", "name": "凌晨班", "start": "23:00", "end": "06:00", "crossesMidnight": True},
    ]])
