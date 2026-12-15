"""M4 model boundaries: integer money, optimistic versions and employee privacy."""
import importlib
import importlib.util

import pytest
from fastapi import FastAPI
from pydantic import TypeAdapter, ValidationError


def contract(module, name):
    path = f"app.schemas.{module}"
    assert importlib.util.find_spec(path) is not None, f"Missing M4 contract: {path}"
    return getattr(importlib.import_module(path), name)


def input_item(**changes):
    return {"shopId": "shop-a", "version": 0, "rateBp": 7000, "adCents": 2000,
            "formulaId": "formula_v1", **changes}


def confirmation(**changes):
    return {"employeeId": "employee-a", "month": "2026-12", "sourceHash": "a" * 64,
            "latestRevision": 0, "reason": "确认月度工资", **changes}


@pytest.mark.parametrize("field,value", [
    ("version", True), ("version", -1), ("version", "0"),
    ("rateBp", 7000.0), ("rateBp", -1), ("rateBp", 10001),
    ("adCents", 20.5), ("adCents", "2000"), ("adCents", -1),
])
def test_shop_overrides_reject_invalid_integer_money_and_versions(field, value):
    model = contract("payroll", "PayrollShopInputUpdateItem")
    with pytest.raises(ValidationError):
        model.model_validate(input_item(**{field: value}))


def test_shop_overrides_preserve_separate_parameters_and_camel_case():
    model = contract("payroll", "SavePayrollShopInputsRequest")
    result = model.model_validate({"items": [input_item(), input_item(shopId="shop-b", rateBp=8000, adCents=0)], "reason": "逐店设置"})
    assert result.model_dump(mode="json")["items"] == [input_item(), input_item(shopId="shop-b", rateBp=8000, adCents=0)]


@pytest.mark.parametrize("items", [[], [input_item(), input_item()], [input_item(shopId=f"s{i}") for i in range(51)]])
def test_shop_override_batch_rejects_empty_duplicate_and_oversized_lists(items):
    model = contract("payroll", "SavePayrollShopInputsRequest")
    with pytest.raises(ValidationError):
        model.model_validate({"items": items, "reason": "逐店设置"})


@pytest.mark.parametrize("changes", [
    {"sourceHash": "too-short"}, {"sourceHash": "a" * 129}, {"latestRevision": True},
    {"shopInputVersions": {"shop-a": -1}}, {"shopInputVersions": {"shop-a": "0"}},
])
def test_snapshot_request_validates_hash_revision_and_every_shop_version(changes):
    model = contract("payroll", "GeneratePayrollSnapshotRequest")
    with pytest.raises(ValidationError):
        model.model_validate({"sourceHash": "a" * 64, "latestRevision": 0,
                              "shopInputVersions": {"shop-a": 0}, "reason": "生成快照", **changes})


@pytest.mark.parametrize("amount", [0, -1, 100.0, "100", True])
def test_adjustments_require_positive_integer_cents(amount):
    model = contract("adjustments", "CreateAdjustmentRequest")
    with pytest.raises(ValidationError):
        model.model_validate({"shopId": "shop-a", "employeeId": "employee-a", "date": "2026-12-03",
                              "type": "临时奖惩", "nature": "bonus", "amountCents": amount, "reason": "奖金"})


@pytest.mark.parametrize("kind", ["客诉/问题扣款", "全勤/绩效奖金", "夜班/加班补贴", "临时奖惩"])
@pytest.mark.parametrize("nature", ["bonus", "deduction"])
def test_adjustment_contract_accepts_all_four_types_and_two_natures(kind, nature):
    model = contract("adjustments", "CreateAdjustmentRequest")
    result = model.model_validate({"shopId": "shop-a", "employeeId": "employee-a", "date": "2026-12-03",
                                  "type": kind, "nature": nature, "amountCents": 10000, "reason": "日常奖惩"})
    assert result.model_dump(mode="json")["amountCents"] == 10000


@pytest.mark.parametrize("changes", [
    {"expectedPendingId": 1}, {"expectedPendingVersion": 1},
    {"expectedPendingId": 0, "expectedPendingVersion": 1},
    {"expectedPendingId": True, "expectedPendingVersion": 1},
    {"expectedPendingId": 1, "expectedPendingVersion": "1"},
])
def test_confirmation_requires_matching_positive_pending_id_and_version(changes):
    model = contract("wages", "ConfirmWageStatementRequest")
    with pytest.raises(ValidationError):
        model.model_validate(confirmation(**changes))


@pytest.mark.parametrize("changes", [{}, {"expectedPendingId": 1, "expectedPendingVersion": 2}])
def test_confirmation_accepts_both_absent_or_both_present_pending_tokens(changes):
    model = contract("wages", "ConfirmWageStatementRequest")
    result = model.model_validate(confirmation(**changes))
    assert result.employee_id == "employee-a"


@pytest.mark.parametrize("month", ["2026-00", "2026-13", "2026-1", "2026-12-03", "26-12"])
def test_monthly_contract_rejects_invalid_month_strings(month):
    model = contract("wages", "EmployeeMonthlyWageItem")
    with pytest.raises(ValidationError):
        model.model_validate({"month": month, "totalAmountCents": 100000, "lastPublishedAt": None})


def test_employee_wages_expose_only_published_monthly_projection_and_keep_negative_cents():
    model = contract("wages", "EmployeeWagesResponse")
    result = model.model_validate({"items": [{"month": "2026-12", "totalAmountCents": -113,
                                             "lastPublishedAt": "2026-12-03T08:00:00+08:00"}]})
    assert result.model_dump(mode="json") == {"role": "employee", "items": [{
        "month": "2026-12", "totalAmountCents": -113, "lastPublishedAt": "2026-12-03T08:00:00+08:00"}]}
    with pytest.raises(ValidationError):
        model.model_validate({"items": [{"month": "2026-12", "totalAmountCents": 100000,
                                         "lastPublishedAt": None, "payments": []}]})


def test_wages_union_uses_role_discriminator_and_employee_has_exact_three_fields():
    union = contract("wages", "WagesOverviewResponse")
    schema = TypeAdapter(union).json_schema()
    assert schema["discriminator"]["propertyName"] == "role"
    assert set(schema["discriminator"]["mapping"]) == {"employee", "manager"}
    assert set(schema["$defs"]["EmployeeMonthlyWageItem"]["properties"]) == {"month", "totalAmountCents", "lastPublishedAt"}


@pytest.mark.parametrize("changes", [{"amountCents": 0}, {"amountCents": -1}, {"amountCents": 1.0},
                                         {"paidOn": "2026-02-30"}, {"note": "x" * 501}])
def test_payment_request_rejects_invalid_money_date_and_long_note(changes):
    model = contract("wages", "CreateWagePaymentRequest")
    with pytest.raises(ValidationError):
        model.model_validate({"version": 1, "amountCents": 100, "paidOn": "2026-12-03",
                              "method": "bank", "reason": "发放", **changes})


def test_payroll_adjustments_and_wages_routers_publish_all_eighteen_operations():
    app = FastAPI()
    for module in ("payroll", "adjustments", "wages"):
        path = f"app.api.v1.{module}"
        assert importlib.util.find_spec(path) is not None, f"Missing M4 router: {path}"
        app.include_router(importlib.import_module(path).router, prefix="/api/v1")
    schema = app.openapi()
    assert len(schema["paths"]) == 17
    assert sum(len(methods) for methods in schema["paths"].values()) == 18
    for path, methods in schema["paths"].items():
        for method, operation in methods.items():
            assert operation["security"] == [{"PayDeskSession": []}]
            if method != "get":
                headers = {p["name"]: p for p in operation["parameters"] if p["in"] == "header"}
                assert headers["X-CSRF-Token"]["required"] is True
                assert headers["X-Request-Id"]["required"] is True
    payment_path = schema["paths"]["/api/v1/wages/statements/{id}/payments/{paymentId}/void"]["post"]
    ids = [p for p in payment_path["parameters"] if p["in"] == "path"]
    assert {p["name"] for p in ids} == {"id", "paymentId"}
    assert all(p["schema"]["minimum"] == 1 for p in ids)
