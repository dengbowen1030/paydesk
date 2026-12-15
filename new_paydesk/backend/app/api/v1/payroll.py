"""M4 per-shop payroll API contracts; business implementation follows in R2."""
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request

from app.core.errors import AppError, ERROR_RESPONSES
from app.schemas.common import Identifier
from app.schemas.m4_common import YearMonth
from app.schemas.payroll import (
    ConfirmPayrollWeekRequest, GeneratePayrollSnapshotRequest, PayrollMonthlyResponse, PayrollOverviewResponse,
    PayrollWeekConfirmation, PayrollWeekResponse,
    SavePayrollShopInputsRequest, ShiftPayrollDetailResponse,
)
from app.schemas.schedules import IsoDate
from .dependencies import (
    MANAGER_DESCRIPTION, csrf_contract, manager_contract, request_id_contract,
    session_contract,
)
from app.services import payroll as service
from app.services import payroll_week
from .m4_common import read, mutate

router = APIRouter(tags=["逐店算薪"], responses=ERROR_RESPONSES,
                   dependencies=[Depends(session_contract), Depends(manager_contract)])
manager_write = [Depends(csrf_contract), Depends(request_id_contract)]


@router.get("/payroll/week", response_model=PayrollWeekResponse, summary="按周查看全店班次工资及确认记录", description=MANAGER_DESCRIPTION)
def payroll_week_overview(
    request: Request,
    week_start: Annotated[IsoDate, Query(alias="weekStart", description="周一的日期")],
) -> PayrollWeekResponse:
    return read(request, PayrollWeekResponse, lambda conn, actor: payroll_week.overview(conn, week_start))


@router.post("/payroll/week/confirm", response_model=PayrollWeekConfirmation, dependencies=manager_write,
             summary="按员工确认整周工资", description=MANAGER_DESCRIPTION + "按周一至周日校验全部门店和班次，保留有效快照，其余班次在同一事务内生成。")
def confirm_payroll_week(request: Request, body: ConfirmPayrollWeekRequest) -> PayrollWeekConfirmation:
    return mutate(request, body, PayrollWeekConfirmation, lambda conn, actor: payroll_week.confirm(conn, actor, body),
                  action="payroll.week.confirm", target=f"{body.week_start}/{body.employee_id}")


@router.get("/payroll/overview", response_model=PayrollOverviewResponse, summary="按日工资草稿概览", description=MANAGER_DESCRIPTION)
def payroll_overview(
    request: Request,
    date: Annotated[IsoDate | None, Query(description="默认北京时间今日。")] = None,
    shop_id: Annotated[Identifier | None, Query(alias="shopId")] = None,
) -> PayrollOverviewResponse:
    return read(request, PayrollOverviewResponse, lambda conn, actor: service.overview(conn, actor, date, shop_id))


@router.get("/payroll/monthly", response_model=PayrollMonthlyResponse, summary="按月汇总工资草稿与奖惩", description=MANAGER_DESCRIPTION)
def payroll_monthly(
    request: Request,
    month: Annotated[YearMonth | None, Query(description="默认北京时间当前月份。")] = None,
    shop_id: Annotated[Identifier | None, Query(alias="shopId")] = None,
) -> PayrollMonthlyResponse:
    return read(request, PayrollMonthlyResponse, lambda conn, actor: service.monthly(conn, month, shop_id))


@router.get("/shifts/{shiftId}/payroll", response_model=ShiftPayrollDetailResponse, summary="逐店算薪明细及冻结版本", description=MANAGER_DESCRIPTION)
def shift_payroll(request: Request, shift_id: Annotated[Identifier, Path(alias="shiftId")]) -> ShiftPayrollDetailResponse:
    return read(request, ShiftPayrollDetailResponse, lambda conn, actor: service.detail(conn, actor, shift_id))


@router.put("/shifts/{shiftId}/payroll/inputs", response_model=ShiftPayrollDetailResponse, dependencies=manager_write, summary="保存逐店算薪覆盖参数", description=MANAGER_DESCRIPTION + "按 shopId 校验各店 version，整批原子保存；逻辑提交必须携带 X-Request-Id。")
def save_payroll_inputs(
    request: Request,
    shift_id: Annotated[Identifier, Path(alias="shiftId")],
    body: SavePayrollShopInputsRequest,
) -> ShiftPayrollDetailResponse:
    return mutate(request, body, ShiftPayrollDetailResponse, lambda conn, actor: service.save_inputs(conn, actor, shift_id, body), action="payroll.inputs", target=shift_id)


@router.post("/shifts/{shiftId}/payroll/snapshots", response_model=ShiftPayrollDetailResponse, status_code=201, dependencies=manager_write, summary="生成逐店冻结算薪快照", description=MANAGER_DESCRIPTION + "校验 sourceHash、latestRevision 与各店输入版本，逐店计算、逐店扣投流后汇总；保留负工资。")
def generate_payroll_snapshot(
    request: Request,
    shift_id: Annotated[Identifier, Path(alias="shiftId")],
    body: GeneratePayrollSnapshotRequest,
) -> ShiftPayrollDetailResponse:
    return mutate(request, body, ShiftPayrollDetailResponse, lambda conn, actor: service.generate(conn, actor, shift_id, body), action="payroll.snapshot", target=shift_id, status=201)
