"""Shared M4 calendar contract."""
from typing import Annotated

from pydantic import Field


YearMonth = Annotated[
    str,
    Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="归属月份 YYYY-MM。", examples=["2026-12"]),
]
