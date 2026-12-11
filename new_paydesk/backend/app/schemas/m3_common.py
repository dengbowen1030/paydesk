"""Shared, wage-free shift projection for handoff and business attribution."""
from typing import Literal

from .common import ContractModel, Identifier, ShiftKey
from .schedules import IsoDate, IsoTimestamp


class ShiftBrief(ContractModel):
    id: Identifier
    date: IsoDate
    slot: ShiftKey
    employee_id: Identifier
    employee_name: str
    shop_ids: list[Identifier]
    shop_names: list[str]
    status: Literal["active", "cancelled", "historical"]
    starts_at: IsoTimestamp
    ends_at: IsoTimestamp
