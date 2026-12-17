"""M4 transport, authorization, privacy and validation contracts over real sessions."""
from contextlib import closing
import json

import pytest

from app.core.db import connect_db
from app.main import create_app
from m2_helpers import M2World, assert_error
from test_openapi import M4_PATHS, assert_public_property_names


REASON = {"reason": "契约测试"}
ACTION = {"version": 1, **REASON}
ADJUSTMENT = {
    "shopId": "A", "employeeId": "e0", "date": "2026-12-03",
    "type": "临时奖惩", "nature": "bonus", "amountCents": 10000, **REASON,
}
ROUTES = [
    ("GET", "/reviews/overview", None),
    ("GET", "/shifts/shift-1/review", None),
    ("PUT", "/shifts/shift-1/reviews/shops/A", {
        "action": "confirm", "version": 0, "startCents": 0, "endCents": 100000,
        "proofVersions": {"start": 1, "end": 1}, **REASON,
    }),
    ("POST", "/business-entries/entry-1/review", {"action": "confirm", **ACTION}),
    ("GET", "/formulas", None),
    ("POST", "/formulas", {"name": "标准公式", "expr": "上下班 * 提成比例", **REASON}),
    ("POST", "/formulas/formula_v1/set-default", REASON),
    ("POST", "/formulas/formula_v1/archive", REASON),
    ("POST", "/formulas/evaluate", {"expr": "ROUND(-1.125, 2)"}),
    ("GET", "/payroll/overview", None),
    ("GET", "/payroll/monthly", None),
    ("GET", "/shifts/shift-1/payroll", None),
    ("PUT", "/shifts/shift-1/payroll/inputs", {"items": [{
        "shopId": "A", "version": 0, "rateBp": 7000, "adCents": 2000,
        "formulaId": "formula_v1",
    }], **REASON}),
    ("POST", "/shifts/shift-1/payroll/snapshots", {
        "sourceHash": "a" * 64, "latestRevision": 0, "shopInputVersions": {"A": 0}, **REASON,
    }),
    ("GET", "/adjustments", None),
    ("POST", "/adjustments", ADJUSTMENT),
    ("PATCH", "/adjustments/adjustment-1", {**ADJUSTMENT, "version": 1}),
    ("POST", "/adjustments/adjustment-1/void", ACTION),
    ("GET", "/wages", None),
    ("GET", "/wages/2026-12/employees/e0", None),
    ("POST", "/wages/confirm", {
        "employeeId": "e0", "month": "2026-12", "sourceHash": "a" * 64,
        "latestRevision": 0, **REASON,
    }),
    ("POST", "/wages/statements/1/publish", ACTION),
    ("POST", "/wages/statements/1/cancel", ACTION),
    ("POST", "/wages/statements/1/payments", {
        "version": 1, "amountCents": 5000, "paidOn": "2026-12-03", "method": "bank", **REASON,
    }),
    ("POST", "/wages/statements/1/payments/1/void", ACTION),
]
WRITES = [route for route in ROUTES if route[0] != "GET"]
MUTATIONS = [route for route in WRITES if route[1] != "/formulas/evaluate"]
MANAGER_ONLY = [route for route in ROUTES if route[1] != "/wages"]
ERROR_CODES = {
    "REVIEW_CONFLICT": 409, "REVIEW_PROOF_STALE": 409, "REVIEW_INCOMPLETE": 409,
    "FORMULA_INVALID": 422, "FORMULA_CONFLICT": 409, "FORMULA_DEFAULT_PROTECTED": 409,
    "PAYROLL_NOT_READY": 409, "PAYROLL_CONFLICT": 409, "ADJUSTMENT_LOCKED": 409,
    "WAGE_NOT_READY": 409, "WAGE_CONFLICT": 409, "WAGE_STATEMENT_STALE": 409,
    "WAGE_NO_DIFFERENCE": 409, "WAGE_ALREADY_PUBLISHED": 409,
    "WAGE_PAYMENT_INVALID": 409, "WAGE_PAYMENT_EXCEEDED": 409,
}


@pytest.fixture(scope="module")
def document():
    return create_app().openapi()


@pytest.fixture
def world(client):
    return M2World(client, employees=1)


def test_m4_inventory_transport_headers_and_creation_statuses(document):
    assert len(M4_PATHS) == 23
    assert sum(map(len, M4_PATHS.values())) == len(ROUTES) == 25
    assert len(MANAGER_ONLY) == 24
    assert len(MUTATIONS) == 15
    creation = {("/formulas", "post"), ("/adjustments", "post"),
                ("/shifts/{shiftId}/payroll/snapshots", "post"),
                ("/wages/statements/{id}/payments", "post")}
    request_id_writes = set()
    for path, methods in M4_PATHS.items():
        for method in methods:
            operation = document["paths"]["/api/v1" + path][method]
            assert {"PayDeskSession": []} in operation["security"]
            assert ("201" if (path, method) in creation else "200") in operation["responses"]
            headers = {p["name"]: p for p in operation.get("parameters", []) if p["in"] == "header"}
            if method != "get":
                assert headers["X-CSRF-Token"]["required"] is True
            if method != "get" and path != "/formulas/evaluate":
                request_id_writes.add((path, method))
                assert headers["X-Request-Id"]["required"] is True
                assert headers["X-Request-Id"]["schema"]["minLength"] == 16
                assert headers["X-Request-Id"]["schema"]["maxLength"] == 128
            else:
                assert "X-Request-Id" not in headers
    assert len(request_id_writes) == 15


def test_employee_wages_discriminator_and_exact_privacy_allowlist(document):
    response = document["paths"]["/api/v1/wages"]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
    assert response["discriminator"] == {
        "propertyName": "role", "mapping": {
            "employee": "#/components/schemas/EmployeeWagesResponse",
            "manager": "#/components/schemas/ManagerWagesOverviewResponse",
        },
    }
    assert len(response["oneOf"]) == 2
    schemas = document["components"]["schemas"]
    assert set(schemas["EmployeeMonthlyWageItem"]["properties"]) == {
        "month", "totalAmountCents", "lastPublishedAt",
    }
    assert schemas["EmployeeMonthlyWageItem"]["additionalProperties"] is False
    assert set(schemas["EmployeeWagesResponse"]["properties"]) == {"role", "items"}
    assert schemas["EmployeeWagesResponse"]["properties"]["items"]["items"] == {
        "$ref": "#/components/schemas/EmployeeMonthlyWageItem",
    }
    assert set(schemas["ShiftWageDisplay"]["properties"]) == {"bookingShopId", "amountCents", "stale"}


@pytest.mark.parametrize("code,status", ERROR_CODES.items())
def test_m4_stable_error_codes(document, code, status):
    from app.core.errors import AppError, ERROR_STATUS, ErrorCode

    assert document["x-error-codes"].get(code) == status
    assert ERROR_STATUS[ErrorCode(code)] == status
    assert AppError(code, status, "业务错误").http_status == status


def test_public_schemas_forbid_legacy_money_and_body_request_ids(document):
    schemas = document["components"]["schemas"]
    assert_public_property_names(schemas)
    assert "email" not in json.dumps(schemas).lower()
    assert schemas["Role"]["enum"] == ["manager", "employee"]
    forbidden = {"requestId", "amount", "startAmount", "endAmount", "ratePercent", "adAmount"}
    for name, schema in schemas.items():
        properties = schema.get("properties", {})
        assert not set(properties) & forbidden, name


@pytest.mark.parametrize("method,path,body", ROUTES)
def test_m4_requires_session_before_placeholder(client, method, path, body):
    response = client.request(method, "/api/v1" + path, json=body)
    assert_error(response, "AUTH_REQUIRED", 401)


@pytest.mark.parametrize("method,path,body", ROUTES)
def test_m4_manager_reaches_implemented_business_after_validation(world, method, path, body):
    response = world.call("m0", method, path, body)
    if path == "/formulas/formula_v1/set-default":
        assert_error(response, "FORMULA_CONFLICT")
    elif path == "/formulas/formula_v1/archive":
        assert_error(response, "FORMULA_DEFAULT_PROTECTED")
    elif path == "/wages/confirm":
        assert_error(response, "WAGE_NOT_READY")
    elif any(part in path for part in ("shift-1", "entry-1", "adjustment-1", "/statements/1")):
        assert_error(response, "NOT_FOUND", 404)
    else:
        assert response.status_code == (201 if method == "POST" and path in {"/formulas", "/adjustments"} else 200), response.text
        result = response.json()
        if path == "/formulas/evaluate":
            assert result["amountCents"] == -113
        elif method == "POST" and path == "/formulas":
            assert result["formula"]["version"] == 2
        elif method == "POST" and path == "/adjustments":
            assert result["adjustment"]["amountCents"] == 10000
        elif path == "/wages/2026-12/employees/e0":
            assert not result["canConfirmOrRefresh"] and result["statements"] == []
        elif path == "/wages":
            assert result["role"] == "manager"
        elif path != "/formulas":
            assert result["items"] == []


@pytest.mark.parametrize("method,path,body", MANAGER_ONLY)
def test_m4_employee_is_forbidden_before_body_validation(world, method, path, body):
    response = world.call("e0", method, path, {} if body is not None else None)
    assert_error(response, "FORBIDDEN", 403)


def test_m4_employee_receives_only_published_month_projection(world):
    response = world.call("e0", "GET", "/wages")
    assert response.status_code == 200
    assert response.json() == {"role": "employee", "items": []}


@pytest.mark.parametrize("method,path,body", WRITES)
@pytest.mark.parametrize("csrf", [None, "incorrect-token"])
def test_m4_writes_require_bound_csrf(world, method, path, body, csrf):
    headers = {"Cookie": world.headers["m0"]["Cookie"], "X-Request-Id": "req-m4-contract-0001"}
    if csrf is not None:
        headers["X-CSRF-Token"] = csrf
    response = world.client.request(method, "/api/v1" + path, json=body, headers=headers)
    assert_error(response, "CSRF_INVALID", 403)


@pytest.mark.parametrize("method,path,body", MUTATIONS)
@pytest.mark.parametrize("key", [None, "short", "x" * 129, "contains whitespace"])
def test_m4_mutations_require_valid_request_id(world, method, path, body, key):
    headers = dict(world.headers["m0"])
    if key is not None:
        headers["X-Request-Id"] = key
    response = world.client.request(method, "/api/v1" + path, json=body, headers=headers)
    assert_error(response, "VALIDATION_ERROR", 422)


def test_stateless_evaluate_has_no_request_id_requirement(world):
    response = world.client.post("/api/v1/formulas/evaluate", json={"expr": "1+1"}, headers=world.headers["m0"])
    assert response.status_code == 200, response.text
    assert response.json()["amountCents"] == 200
    assert world.sql("SELECT * FROM idempotency_keys") == []


@pytest.mark.parametrize("status", ["pending", "rejected", "disabled"])
@pytest.mark.parametrize("method,path,body", ROUTES)
def test_m4_nonapproved_accounts_cannot_reach_placeholder(world, method, path, body, status):
    with closing(connect_db(world.path)) as connection:
        connection.execute("UPDATE users SET status=? WHERE id='m0'", (status,))
    assert_error(world.call("m0", method, path, body), "ACCOUNT_NOT_APPROVED", 403)


@pytest.mark.parametrize("path", [
    "/reviews/overview?date=2026-02-30", "/reviews/overview?shopId=",
    "/payroll/overview?date=2026-2-01", "/payroll/overview?shopId=",
    "/payroll/monthly?month=2026-13", "/payroll/monthly?shopId=",
    "/adjustments?month=2026-00", "/adjustments?employeeId=",
    "/adjustments?nature=unknown", "/adjustments?includeVoided=unknown",
    "/formulas?includeArchived=unknown", "/wages?month=2026-1",
    "/wages/2026-13/employees/e0", "/shifts/" + "s" * 129 + "/review",
    "/shifts/" + "s" * 129 + "/payroll",
])
def test_m4_invalid_read_parameters_are_rejected(world, path):
    assert_error(world.call("m0", "GET", path), "VALIDATION_ERROR", 422)


@pytest.mark.parametrize("path", [
    "/wages/statements/0/publish", "/wages/statements/-1/cancel",
    "/wages/statements/text/payments", "/wages/statements/1/payments/0/void",
])
def test_m4_invalid_numeric_paths_are_rejected(world, path):
    body = ROUTES[-2][2] if path.endswith("/payments") else ACTION
    assert_error(world.call("m0", "POST", path, body), "VALIDATION_ERROR", 422)


@pytest.mark.parametrize("method,path,body", WRITES)
def test_m4_json_body_rejects_request_id(world, method, path, body):
    assert_error(world.call("m0", method, path, {**body, "requestId": "req-m4-contract-0001"}), "VALIDATION_ERROR", 422)
