"""M4 monthly wages: manager settlement and strict employee summary contracts."""
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request
from pydantic import TypeAdapter

from app.core.errors import AppError, ERROR_RESPONSES
from app.schemas.common import Identifier
from app.schemas.m4_common import YearMonth
from app.schemas.wages import (
    ConfirmWageStatementRequest, ConfirmWageStatementResponse, CreateWagePaymentRequest,
    ManagerEmployeeWageDetailResponse, VoidWagePaymentRequest, WageStatementActionRequest,
    WageStatementMutationResponse, WagesOverviewResponse,
)
from .dependencies import (
    APPROVED_DESCRIPTION, MANAGER_DESCRIPTION, csrf_contract, manager_contract,
    request_id_contract, session_contract,
)
from app.core.db import request_db
from app.core.security import require_session
from app.services import wages as service
from app.services.m4_common import safe_amounts
from .m4_common import read, mutate

router = APIRouter(tags=["月度工资"], responses=ERROR_RESPONSES,
                   dependencies=[Depends(session_contract)])
manager_read = [Depends(manager_contract)]
manager_write = [Depends(manager_contract), Depends(csrf_contract), Depends(request_id_contract)]


@router.get("/wages", response_model=WagesOverviewResponse, summary="月度工资概览", description=APPROVED_DESCRIPTION + "按 role 判别响应；员工仅见本人已公布月份、总金额与最新公布时间，绝不返回公式、明细、比例或发放流水。")
def wages_overview(request: Request, month: Annotated[YearMonth | None, Query()] = None) -> WagesOverviewResponse:
    with request_db(request) as conn:
        return TypeAdapter(WagesOverviewResponse).validate_python(safe_amounts(service.overview(conn, require_session(request), month)))


@router.get("/wages/{month}/employees/{employeeId}", response_model=ManagerEmployeeWageDetailResponse, dependencies=manager_read, summary="员工月度结算明细", description=MANAGER_DESCRIPTION)
def employee_wage_detail(
    request: Request,
    month: Annotated[YearMonth, Path()],
    employee_id: Annotated[Identifier, Path(alias="employeeId")],
) -> ManagerEmployeeWageDetailResponse:
    return read(request, ManagerEmployeeWageDetailResponse, lambda conn, actor: service.detail(conn, employee_id, month))


@router.post("/wages/confirm", response_model=ConfirmWageStatementResponse, dependencies=manager_write, summary="确认或刷新唯一待公布工资单", description=MANAGER_DESCRIPTION + "同人同月最多一张未公布单；刷新在单事务内撤销旧单，差额为 0 时仅撤销不新建。")
def confirm_wage_statement(request: Request, body: ConfirmWageStatementRequest) -> ConfirmWageStatementResponse:
    return mutate(request, body, ConfirmWageStatementResponse, lambda conn, actor: service.confirm(conn, actor, body), action="wage.confirm", target=body.employee_id + "/" + body.month)


@router.post("/wages/statements/{id}/publish", response_model=WageStatementMutationResponse, dependencies=manager_write, summary="公布工资单", description=MANAGER_DESCRIPTION + "过期单禁止公布，已公布单永久冻结；同步更新员工可见月度总额。")
def publish_wage_statement(request: Request, id: Annotated[int, Path(ge=1)], body: WageStatementActionRequest) -> WageStatementMutationResponse:
    return mutate(request, body, WageStatementMutationResponse, lambda conn, actor: service.mutate_statement(conn, actor, id, body, "publish"), action="wage.publish", target=id)


@router.post("/wages/statements/{id}/cancel", response_model=WageStatementMutationResponse, dependencies=manager_write, summary="撤销待公布工资单", description=MANAGER_DESCRIPTION + "仅未公布单可撤销，已公布单永久冻结。")
def cancel_wage_statement(request: Request, id: Annotated[int, Path(ge=1)], body: WageStatementActionRequest) -> WageStatementMutationResponse:
    return mutate(request, body, WageStatementMutationResponse, lambda conn, actor: service.mutate_statement(conn, actor, id, body, "cancel"), action="wage.cancel", target=id)


@router.post("/wages/statements/{id}/payments", response_model=WageStatementMutationResponse, status_code=201, dependencies=manager_write, summary="登记线下工资发放", description=MANAGER_DESCRIPTION + "仅已公布正数工资单可发放，累计不超过本单应发，发放日期不得晚于北京时间今日。")
def create_wage_payment(request: Request, id: Annotated[int, Path(ge=1)], body: CreateWagePaymentRequest) -> WageStatementMutationResponse:
    return mutate(request, body, WageStatementMutationResponse, lambda conn, actor: service.mutate_statement(conn, actor, id, body, "payment"), action="wage.payment", target=id, status=201)


@router.post("/wages/statements/{id}/payments/{paymentId}/void", response_model=WageStatementMutationResponse, dependencies=manager_write, summary="作废工资发放记录", description=MANAGER_DESCRIPTION + "按工资单 version 防并发，保留原发放流水与作废审计。")
def void_wage_payment(
    request: Request,
    id: Annotated[int, Path(ge=1)],
    payment_id: Annotated[int, Path(alias="paymentId", ge=1)],
    body: VoidWagePaymentRequest,
) -> WageStatementMutationResponse:
    return mutate(request, body, WageStatementMutationResponse, lambda conn, actor: service.mutate_statement(conn, actor, id, body, "payment_void", payment_id), action="wage.payment_void", target=id)
