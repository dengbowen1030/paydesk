"""Server clock and immutable four-slot definitions."""
from datetime import datetime, timedelta, timezone
import time

from fastapi import APIRouter, Depends, Request

from app.core.errors import ERROR_RESPONSES
from app.core.security import require_session
from app.schemas.system import ShiftSlotsResponse, TimeResponse
from .dependencies import APPROVED_DESCRIPTION, session_contract

router = APIRouter(tags=["系统"], responses=ERROR_RESPONSES)


@router.get("/time", response_model=TimeResponse, summary="读取服务端北京时间", description="公开只读接口；iso8601 带 +08:00 偏移，epochMs 与该时间表示同一瞬间，tz 为 Asia/Shanghai。")
def server_time() -> TimeResponse:
    epoch_ms = time.time_ns() // 1_000_000
    return TimeResponse(iso8601=datetime.fromtimestamp(epoch_ms / 1000, timezone(timedelta(hours=8))),
                        epochMs=epoch_ms, tz='Asia/Shanghai')


@router.get("/shift-slots", response_model=ShiftSlotsResponse, dependencies=[Depends(session_contract)], summary="读取四个内置班次", description=APPROVED_DESCRIPTION + "morning 早班 06:00–13:00；afternoon 下午班 13:00–18:00；evening 晚班 18:00–23:00；overnight 凌晨班 23:00–06:00，跨零点且归属开始日期。只读，不提供编辑接口。")
def shift_slots(request: Request) -> ShiftSlotsResponse:
    require_session(request)
    return ShiftSlotsResponse(items=[
        {'key': 'morning', 'name': '早班', 'start': '06:00', 'end': '13:00', 'crossesMidnight': False},
        {'key': 'afternoon', 'name': '下午班', 'start': '13:00', 'end': '18:00', 'crossesMidnight': False},
        {'key': 'evening', 'name': '晚班', 'start': '18:00', 'end': '23:00', 'crossesMidnight': False},
        {'key': 'overnight', 'name': '凌晨班', 'start': '23:00', 'end': '06:00', 'crossesMidnight': True},
    ])
