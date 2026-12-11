"""M4 formula management and stateless evaluation contracts."""
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request

from app.core.errors import AppError, ERROR_RESPONSES
from app.schemas.common import Identifier
from app.schemas.formulas import (
    CreateFormulaRequest, EvaluateFormulaRequest, EvaluateFormulaResponse,
    FormulaActionRequest, FormulaMutationResponse, FormulasListResponse,
)
from .dependencies import (
    MANAGER_DESCRIPTION, csrf_contract, manager_contract, request_id_contract, session_contract,
)
from app.services import formulas as service
from .m4_common import read, mutate

router = APIRouter(
    tags=["自定义公式"], responses=ERROR_RESPONSES,
    dependencies=[Depends(session_contract), Depends(manager_contract)],
)
manager_write = [Depends(csrf_contract), Depends(request_id_contract)]


@router.get("/formulas", response_model=FormulasListResponse, summary="版本化公式列表", description=MANAGER_DESCRIPTION)
def list_formulas(request: Request, include_archived: Annotated[bool, Query(alias="includeArchived")] = True) -> FormulasListResponse:
    return read(request, FormulasListResponse, lambda conn, actor: service.listing(conn, include_archived))


@router.post("/formulas", response_model=FormulaMutationResponse, status_code=201, dependencies=manager_write, summary="新建或复制公式版本", description=MANAGER_DESCRIPTION)
def create_formula(request: Request, body: CreateFormulaRequest) -> FormulaMutationResponse:
    from app.services.formula_engine import compile_formula
    invalid = None
    try:
        compile_formula(body.expr)
    except AppError as error:
        invalid = error
    def create(conn, actor):
        # Parse outside the write lock; a previously committed request ID still
        # takes precedence over a new, invalid business intent.
        if invalid is not None:
            raise invalid
        return service.create(conn, actor, body)
    return mutate(request, body, FormulaMutationResponse, create, action="formula.create", status=201)


@router.post("/formulas/{id}/set-default", response_model=FormulaMutationResponse, dependencies=manager_write, summary="切换默认公式", description=MANAGER_DESCRIPTION)
def set_default_formula(request: Request, id: Annotated[Identifier, Path()], body: FormulaActionRequest) -> FormulaMutationResponse:
    return mutate(request, body, FormulaMutationResponse, lambda conn, actor: service.change(conn, actor, id, body, "set_default"), action="formula.default", target=id)


@router.post("/formulas/{id}/archive", response_model=FormulaMutationResponse, dependencies=manager_write, summary="归档非默认公式", description=MANAGER_DESCRIPTION)
def archive_formula(request: Request, id: Annotated[Identifier, Path()], body: FormulaActionRequest) -> FormulaMutationResponse:
    return mutate(request, body, FormulaMutationResponse, lambda conn, actor: service.change(conn, actor, id, body, "archive"), action="formula.archive", target=id)


@router.post("/formulas/evaluate", response_model=EvaluateFormulaResponse, dependencies=[Depends(csrf_contract)], summary="后端公式实时试算", description=MANAGER_DESCRIPTION + "无状态试算，只校验 CSRF，不要求 X-Request-Id。")
def evaluate_formula(body: EvaluateFormulaRequest) -> EvaluateFormulaResponse:
    return EvaluateFormulaResponse.model_validate(service.preview(body))
