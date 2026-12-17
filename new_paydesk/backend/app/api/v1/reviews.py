"""M4 manager review endpoints; R1 validates the full transport contract."""
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request

from app.core.errors import AppError, ERROR_RESPONSES
from app.schemas.common import Identifier
from app.schemas.reviews import (
    ReviewBusinessEntryRequest, ReviewBusinessEntryResponse, ReviewOverviewResponse,
    SaveShopReviewRequest, ShiftReviewDetailResponse,
)
from app.schemas.schedules import IsoDate
from .dependencies import (
    MANAGER_DESCRIPTION, csrf_contract, manager_contract, request_id_contract, session_contract,
)
from app.services import reviews as service
from .m4_common import read, mutate

router = APIRouter(
    tags=["店长核对"], responses=ERROR_RESPONSES,
    dependencies=[Depends(session_contract), Depends(manager_contract)],
)
manager_write = [Depends(csrf_contract), Depends(request_id_contract)]


@router.get("/reviews/overview", response_model=ReviewOverviewResponse, summary="按日核对进度", description=MANAGER_DESCRIPTION)
def review_overview(
    request: Request,
    date: Annotated[IsoDate | None, Query(description="未指定时默认北京时间今日。")] = None,
    shop_id: Annotated[Identifier | None, Query(alias="shopId")] = None,
) -> ReviewOverviewResponse:
    return read(request, ReviewOverviewResponse, lambda conn, actor: service.overview(conn, actor, date, shop_id))


@router.get("/shifts/{shiftId}/review", response_model=ShiftReviewDetailResponse, summary="班次逐店核对详情", description=MANAGER_DESCRIPTION)
def shift_review(request: Request, shift_id: Annotated[Identifier, Path(alias="shiftId")]) -> ShiftReviewDetailResponse:
    return read(request, ShiftReviewDetailResponse, lambda conn, actor: service.detail(conn, actor, shift_id))


@router.put("/shifts/{shiftId}/reviews/shops/{shopId}", response_model=ShiftReviewDetailResponse, dependencies=manager_write,
            summary="保存草稿或确认门店核对",
            description=MANAGER_DESCRIPTION + "上下班分开合计发货金额、交易金额、单笔额外金额及各额外项目。额外项目按数组顺序保存，金额可正可负或为零，传空数组清除。")
def save_shop_review(
    request: Request,
    shift_id: Annotated[Identifier, Path(alias="shiftId")],
    shop_id: Annotated[Identifier, Path(alias="shopId")],
    body: SaveShopReviewRequest,
) -> ShiftReviewDetailResponse:
    return mutate(request, body, ShiftReviewDetailResponse,
                  lambda conn, actor: service.save_shop(conn, actor, shift_id, shop_id, body, settings=request.app.state.settings),
                  action="review.shop", target=shift_id + "/" + shop_id)


@router.post("/business-entries/{entryId}/review", response_model=ReviewBusinessEntryResponse, dependencies=manager_write, summary="确认、退回待核或驳回分类业务", description=MANAGER_DESCRIPTION + "reject 记录不通过原因。员工修正重交或店长用 reset 撤回驳回后，可重新审核。reset 也可撤回已确认业务。换号调薪确认与撤销整笔生效，双方工资归入原提交班次的业务日。已撤回业务不能核对。")
def review_business_entry(
    request: Request,
    entry_id: Annotated[Identifier, Path(alias="entryId")],
    body: ReviewBusinessEntryRequest,
) -> ReviewBusinessEntryResponse:
    return mutate(request, body, ReviewBusinessEntryResponse,
                  lambda conn, actor: service.review_business(conn, actor, entry_id, body, settings=request.app.state.settings),
                  action="review.business", target=entry_id)
