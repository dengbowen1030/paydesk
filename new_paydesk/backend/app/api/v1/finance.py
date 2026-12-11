"""M5 finance adapter with one authenticated, idempotent transaction per mutation."""
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request
from fastapi.responses import JSONResponse

from app.core.errors import AppError, ERROR_RESPONSES
from app.core.audit import record_audit
from app.core.db import request_db
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, revalidate_session
from app.services import finance as service
from app.services.m2_common import request_hash
from app.services.m4_common import safe_amounts
from .m4_common import read
from app.schemas.common import Identifier
from app.schemas.finance import (
    CreateDailyLedgerRequest, UpdateDailyLedgerRequest, DailyLedgerResponse,
    DailyLedgersResponse, FinanceVersionRequest, CreateExpenseRequest,
    UpdateExpenseRequest, ExpenseResponse, ExpensesResponse, MonthFeesResponse,
    SaveMonthFeeRequest, MonthFeeResponse, ProfitReportResponse,
)
from app.schemas.m4_common import YearMonth
from app.schemas.schedules import IsoDate
from .dependencies import session_contract, manager_contract, csrf_contract, request_id_contract, MANAGER_DESCRIPTION

router = APIRouter(tags=["经营与财务"], responses=ERROR_RESPONSES,
                   dependencies=[Depends(session_contract), Depends(manager_contract)])
write = [Depends(csrf_contract), Depends(request_id_contract)]


def mutate(request, body, model, operation, *, action, status=200):
    endpoint = request.method + " " + request.scope["route"].path
    signature = request_hash(body, **request.path_params)
    request_id = request.headers["X-Request-Id"]
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request, conn, manager=True)
        prior = replay(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=signature)
        if prior:
            safe_amounts(prior.body)
            return JSONResponse(status_code=prior.status, content=prior.body)
        safe_amounts(body)
        result, before, target = operation(conn, actor)
        validated = model.model_validate(safe_amounts(result))
        payload = validated.model_dump(mode="json", by_alias=True)
        record_audit(conn, actor_id=actor["id"], action=action, target_type=action.split(".")[0],
                     target_id=str(target), reason=body.reason, before=before, after=payload, ip=client_ip(request))
        remember(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=signature,
                 response=StoredResponse(status=status, body=payload))
        return validated


@router.get("/daily-ledgers", response_model=DailyLedgersResponse, description=MANAGER_DESCRIPTION, summary="查询每日流水及未录入日期")
def daily_ledgers(request: Request, date_from: Annotated[IsoDate, Query(alias="dateFrom")], date_to: Annotated[IsoDate, Query(alias="dateTo")], shop_id: Annotated[Identifier | None, Query(alias="shopId")] = None, include_voided: Annotated[bool, Query(alias="includeVoided")] = False):
    return read(request, DailyLedgersResponse, lambda conn, actor: service.daily_listing(conn, date_from, date_to, shop_id, include_voided))


@router.post("/daily-ledgers", response_model=DailyLedgerResponse, status_code=201, dependencies=write, summary="新增同店同日唯一流水")
def create_daily(request: Request, body: CreateDailyLedgerRequest):
    return mutate(request, body, DailyLedgerResponse, lambda conn, actor: service.save_daily(conn, actor, body), action="finance.daily.create", status=201)


@router.patch("/daily-ledgers/{id}", response_model=DailyLedgerResponse, dependencies=write, summary="编辑日流水；历史来源按版本及原因修订留痕", description="历史原档保持不变，显式修订追加来源版本后更新有效镜像；不能直接覆盖冻结记录。")
def update_daily(request: Request, id: Annotated[Identifier, Path()], body: UpdateDailyLedgerRequest):
    return mutate(request, body, DailyLedgerResponse, lambda conn, actor: service.save_daily(conn, actor, body, id), action="finance.daily.update")


@router.post("/daily-ledgers/{id}/void", response_model=DailyLedgerResponse, dependencies=write, summary="软作废日流水")
def void_daily(request: Request, id: Annotated[Identifier, Path()], body: FinanceVersionRequest):
    return mutate(request, body, DailyLedgerResponse, lambda conn, actor: service.save_daily(conn, actor, body, id, "void"), action="finance.daily.void")


@router.post("/daily-ledgers/{id}/restore", response_model=DailyLedgerResponse, dependencies=write, summary="恢复已作废日流水")
def restore_daily(request: Request, id: Annotated[Identifier, Path()], body: FinanceVersionRequest):
    return mutate(request, body, DailyLedgerResponse, lambda conn, actor: service.save_daily(conn, actor, body, id, "restore"), action="finance.daily.restore")


@router.get("/expenses", response_model=ExpensesResponse, summary="查询其他收支")
def expenses(request: Request, month: Annotated[YearMonth | None, Query()] = None, shop_id: Annotated[Identifier | None, Query(alias="shopId")] = None, include_voided: Annotated[bool, Query(alias="includeVoided")] = False):
    return read(request, ExpensesResponse, lambda conn, actor: service.expenses_listing(conn, month, shop_id, include_voided))


@router.post("/expenses", response_model=ExpenseResponse, status_code=201, dependencies=write, summary="新增其他收支")
def create_expense(request: Request, body: CreateExpenseRequest):
    return mutate(request, body, ExpenseResponse, lambda conn, actor: service.save_expense(conn, actor, body), action="finance.expense.create", status=201)


@router.patch("/expenses/{id}", response_model=ExpenseResponse, dependencies=write, summary="编辑其他收支；历史来源按版本及原因修订留痕")
def update_expense(request: Request, id: Annotated[Identifier, Path()], body: UpdateExpenseRequest):
    return mutate(request, body, ExpenseResponse, lambda conn, actor: service.save_expense(conn, actor, body, id), action="finance.expense.update")


@router.post("/expenses/{id}/void", response_model=ExpenseResponse, dependencies=write, summary="软作废其他收支")
def void_expense(request: Request, id: Annotated[Identifier, Path()], body: FinanceVersionRequest):
    return mutate(request, body, ExpenseResponse, lambda conn, actor: service.save_expense(conn, actor, body, id, True), action="finance.expense.void")


@router.get("/month-fees", response_model=MonthFeesResponse, summary="查询逐店月度闲鱼抽成")
def month_fees(request: Request, month: Annotated[YearMonth, Query()], shop_id: Annotated[Identifier | None, Query(alias="shopId")] = None):
    return read(request, MonthFeesResponse, lambda conn, actor: service.month_fees(conn, month, shop_id))


@router.put("/month-fees/{shopId}/{month}", response_model=MonthFeeResponse, dependencies=write, summary="保存门店月度抽成；历史来源按版本及原因修订留痕")
def save_month_fee(request: Request, shopId: Annotated[Identifier, Path()], month: Annotated[YearMonth, Path()], body: SaveMonthFeeRequest):
    return mutate(request, body, MonthFeeResponse, lambda conn, actor: service.save_month_fee(conn, actor, shopId, month, body), action="finance.month_fee.update")


@router.get("/profit-reports", response_model=ProfitReportResponse, summary="月度/年度利润与趋势，工资按应发金额扣减")
def profit_reports(request: Request, year: Annotated[int, Query(ge=1900, le=2100)], month: Annotated[YearMonth | None, Query()] = None, shop_id: Annotated[Identifier | None, Query(alias="shopId")] = None):
    return read(request, ProfitReportResponse, lambda conn, actor: service.profit_report(conn, year, month, shop_id))

