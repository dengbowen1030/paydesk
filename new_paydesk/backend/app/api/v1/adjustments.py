"""M4 daily adjustment API contracts; authenticated R1 placeholders."""
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request

from app.core.errors import AppError, ERROR_RESPONSES
from app.schemas.adjustments import (
    AdjustmentMutationResponse, AdjustmentNature, AdjustmentsListResponse,
    CreateAdjustmentRequest, UpdateAdjustmentRequest, VoidAdjustmentRequest,
)
from app.schemas.common import Identifier
from app.schemas.m4_common import YearMonth
from .dependencies import (
    MANAGER_DESCRIPTION, csrf_contract, manager_contract, request_id_contract,
    session_contract,
)
from app.services import adjustments as service
from .m4_common import read, mutate

router = APIRouter(tags=["奖惩记录"], responses=ERROR_RESPONSES,
                   dependencies=[Depends(session_contract), Depends(manager_contract)])
manager_write = [Depends(csrf_contract), Depends(request_id_contract)]


@router.get("/adjustments", response_model=AdjustmentsListResponse, summary="查询日常奖惩记录", description=MANAGER_DESCRIPTION)
def list_adjustments(
    request: Request,
    month: Annotated[YearMonth | None, Query()] = None,
    shop_id: Annotated[Identifier | None, Query(alias="shopId")] = None,
    employee_id: Annotated[Identifier | None, Query(alias="employeeId")] = None,
    nature: Annotated[AdjustmentNature | None, Query()] = None,
    include_voided: Annotated[bool, Query(alias="includeVoided")] = False,
) -> AdjustmentsListResponse:
    return read(request, AdjustmentsListResponse, lambda conn, actor: service.listing(conn, month, shop_id, employee_id, nature, include_voided))


@router.post("/adjustments", response_model=AdjustmentMutationResponse, status_code=201, dependencies=manager_write, summary="新增奖惩记录", description=MANAGER_DESCRIPTION + "冻结员工姓名快照，按记录日期归属月份，金额为正整数分。")
def create_adjustment(request: Request, body: CreateAdjustmentRequest) -> AdjustmentMutationResponse:
    return mutate(request, body, AdjustmentMutationResponse, lambda conn, actor: service.save(conn, actor, body), action="adjustment.create", status=201)


@router.patch("/adjustments/{id}", response_model=AdjustmentMutationResponse, dependencies=manager_write, summary="编辑奖惩记录", description=MANAGER_DESCRIPTION + "提交完整目标记录及 version/reason；已作废或历史铁锁记录禁止修改。")
def update_adjustment(request: Request, id: Annotated[Identifier, Path()], body: UpdateAdjustmentRequest) -> AdjustmentMutationResponse:
    return mutate(request, body, AdjustmentMutationResponse, lambda conn, actor: service.save(conn, actor, body, id), action="adjustment.update", target=id)


@router.post("/adjustments/{id}/void", response_model=AdjustmentMutationResponse, dependencies=manager_write, summary="软作废奖惩记录", description=MANAGER_DESCRIPTION + "保留记录及操作历史；已作废或历史铁锁记录禁止再次作废。")
def void_adjustment(request: Request, id: Annotated[Identifier, Path()], body: VoidAdjustmentRequest) -> AdjustmentMutationResponse:
    return mutate(request, body, AdjustmentMutationResponse, lambda conn, actor: service.save(conn, actor, body, id, True), action="adjustment.void", target=id)
