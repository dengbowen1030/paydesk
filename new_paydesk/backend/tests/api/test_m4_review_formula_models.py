"""M4 review/formula input boundaries and legacy-history response guard."""
import pytest
from pydantic import TypeAdapter, ValidationError


def test_review_draft_accepts_missing_amounts_and_confirm_accepts_zero():
    from app.schemas.reviews import SaveShopReviewRequest

    draft = SaveShopReviewRequest(action="draft", version=0, proofVersions={}, reason="保存草稿")
    assert draft.model_dump()["startCents"] is None
    confirm = SaveShopReviewRequest(action="confirm", version=1, startCents=0, endCents=100,
                                    proofVersions={"start": 1, "end": 2}, reason="核对完成")
    assert confirm.model_dump()["proofVersions"] == {"start": 1, "end": 2}


@pytest.mark.parametrize("field,value", [
    ("startCents", None), ("endCents", None), ("startCents", 1.25),
    ("endCents", "100"), ("version", True), ("version", -1),
    ("proofVersions", {"start": 0}), ("proofVersions", {"start": True}),
    ("proofVersions", {"middle": 1}), ("reason", "  "),
])
def test_review_confirmation_rejects_incomplete_or_noninteger_input(field, value):
    from app.schemas.reviews import SaveShopReviewRequest

    body = {"action": "confirm", "version": 0, "startCents": 0, "endCents": 100,
            "proofVersions": {"start": 1, "end": 1}, "reason": "核对完成"}
    with pytest.raises(ValidationError):
        SaveShopReviewRequest.model_validate({**body, field: value})


@pytest.mark.parametrize("snapshot", [
    {"startAmount": 1.2}, {"endAmount": None}, {"entry": {"amount": 2.5}},
    {"changes": [{"ratePercent": 70}]}, {"adAmount": 20},
])
def test_review_history_rejects_legacy_float_money_keys_at_any_depth(snapshot):
    from app.schemas.reviews import ReviewEventItem

    with pytest.raises(ValidationError):
        ReviewEventItem(id=1, actorName="店长", reason="核对", createdAt="2026-12-03T00:00:00+08:00",
                        before=None, after=snapshot)


def test_review_history_keeps_structured_cent_projection():
    from app.schemas.reviews import ReviewEventItem

    event = ReviewEventItem(id=1, actorName="店长", reason="核对", createdAt="2026-12-03T00:00:00+08:00",
                           before=None, after={"startCents": 100, "endCents": 200,
                                               "entry": {"amountCents": 500}, "status": "checked"})
    assert event.model_dump()["after"]["entry"] == {"amountCents": 500}


@pytest.mark.parametrize("snapshot", [
    {"startCents": 1.25}, {"endCents": "200"}, {"entries": [{"amountCents": True}]},
    {"entry": {"rateBp": 70.0}},
])
def test_review_history_rejects_noninteger_projected_money(snapshot):
    from app.schemas.reviews import ReviewEventItem

    with pytest.raises(ValidationError):
        ReviewEventItem(id=1, actorName="店长", reason="核对", createdAt="2026-12-03T00:00:00+08:00",
                        before=snapshot, after={"status": "pending"})


def test_formula_creation_strips_name_and_expression_without_rewriting_note():
    from app.schemas.formulas import CreateFormulaRequest

    formula = CreateFormulaRequest(name=" 标准公式 ", expr=" ROUND(上下班 * 提成比例, 2) ",
                                   note=" 备注原文 ", reason="新增公式")
    assert formula.model_dump() == {
        "name": "标准公式", "expr": "ROUND(上下班 * 提成比例, 2)", "note": " 备注原文 ",
        "parentFormulaId": None, "setAsDefault": False, "reason": "新增公式",
    }


@pytest.mark.parametrize("field,value", [
    ("name", "  "), ("name", "名" * 81), ("expr", "\t\n"),
    ("expr", "a" * 1001), ("note", "注" * 2001), ("reason", " "),
])
def test_formula_creation_rejects_blank_or_oversized_text(field, value):
    from app.schemas.formulas import CreateFormulaRequest

    with pytest.raises(ValidationError):
        CreateFormulaRequest.model_validate({"name": "公式", "expr": "commute", "reason": "新增", field: value})


def test_formula_evaluation_defaults_and_negative_commute_are_exact_integer_cents():
    from app.schemas.formulas import EvaluateFormulaRequest

    request = EvaluateFormulaRequest(expr="commute")
    assert request.model_dump() == {
        "expr": "commute", "roundingMode": "ROUND_HALF_UP", "variables": {
            "commuteCents": 0, "refundCents": 0, "transferCents": 0, "commissionCents": 0,
            "depositCents": 0, "costCents": 0, "afterSalesCents": 0, "rateBp": 7000,
            "adSpendCents": 0,
        },
    }
    assert EvaluateFormulaRequest(expr="a", roundingMode="LEGACY_JS_ROUND",
                                  variables={"commuteCents": -113}).variables.commute_cents == -113


@pytest.mark.parametrize("variables", [
    {"commuteCents": 1.25}, {"rateBp": 7000.0}, {"rateBp": -1}, {"rateBp": 10001},
    {"refundCents": -1}, {"adSpendCents": True}, {"amount": 1},
])
def test_formula_evaluation_rejects_unsafe_money_and_rate_inputs(variables):
    from app.schemas.formulas import EvaluateFormulaRequest

    with pytest.raises(ValidationError):
        EvaluateFormulaRequest(expr="a", variables=variables)


@pytest.mark.parametrize("month", ["2026-00", "2026-13", "2026-1", "26-12", "2026-12-01"])
def test_year_month_rejects_malformed_calendar_month(month):
    from app.schemas.m4_common import YearMonth

    with pytest.raises(ValidationError):
        TypeAdapter(YearMonth).validate_python(month)


def test_year_month_accepts_canonical_month():
    from app.schemas.m4_common import YearMonth

    assert TypeAdapter(YearMonth).validate_python("2026-12") == "2026-12"


def test_reviews_and_formulas_publish_all_typed_operations_with_header_contracts():
    from fastapi import FastAPI
    from app.api.v1.reviews import router as reviews_router
    from app.api.v1.formulas import router as formulas_router

    application = FastAPI()
    application.include_router(reviews_router, prefix="/api/v1")
    application.include_router(formulas_router, prefix="/api/v1")
    paths = application.openapi()["paths"]
    assert {path: set(methods) for path, methods in paths.items()} == {
        "/api/v1/reviews/overview": {"get"}, "/api/v1/shifts/{shiftId}/review": {"get"},
        "/api/v1/shifts/{shiftId}/reviews/shops/{shopId}": {"put"},
        "/api/v1/business-entries/{entryId}/review": {"post"},
        "/api/v1/formulas": {"get", "post"}, "/api/v1/formulas/{id}/set-default": {"post"},
        "/api/v1/formulas/{id}/archive": {"post"}, "/api/v1/formulas/evaluate": {"post"},
    }
    for path, methods in paths.items():
        for method, operation in methods.items():
            assert operation["security"] == [{"PayDeskSession": []}]
            assert "501" in operation["responses"]
            if method != "get":
                headers = {p["name"]: p["required"] for p in operation["parameters"] if p["in"] == "header"}
                assert headers["X-CSRF-Token"]
                if path.endswith("/evaluate"):
                    assert "X-Request-Id" not in headers
                else:
                    assert headers["X-Request-Id"]
