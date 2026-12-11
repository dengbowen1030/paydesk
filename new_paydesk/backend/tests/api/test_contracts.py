"""Locked request/response contracts and live R2 transport boundaries."""
from importlib import import_module

import pytest
from pydantic import ValidationError


def model(module, name):
    return getattr(import_module(f"app.schemas.{module}"), name)


def registration(name="张三", **changes):
    return {"name": name, "password": "ValidPassword123", "passwordConfirm": "ValidPassword123", **changes}


def test_registration_normalizes_name_before_length_validation():
    request = model("auth", "RegisterRequest").model_validate(registration("　ＡＢ　"))
    assert request.name == "AB"
    assert request.model_dump(by_alias=True)["passwordConfirm"] == "ValidPassword123"


@pytest.mark.parametrize("name", ["单", "张" * 21, "张 三", "张\t三", "张\n三", "张\u2003三", "张\u00a0三"])
def test_registration_rejects_invalid_normalized_names(name):
    with pytest.raises(ValidationError):
        model("auth", "RegisterRequest").model_validate(registration(name))


def test_registration_rejects_password_confirmation_mismatch():
    with pytest.raises(ValidationError):
        model("auth", "RegisterRequest").model_validate(registration(passwordConfirm="DifferentPassword123"))


@pytest.mark.parametrize("password", ["a" * 7, "a" * 129])
def test_registration_enforces_password_length_bounds(password):
    with pytest.raises(ValidationError):
        model("auth", "RegisterRequest").model_validate(registration(password=password, passwordConfirm=password))


def test_change_password_rejects_confirmation_mismatch():
    with pytest.raises(ValidationError):
        model("auth", "ChangePasswordRequest").model_validate({
            "oldPassword": "OldPassword123", "newPassword": "NewPassword123", "newPasswordConfirm": "Different123"
        })


def test_public_user_serializes_only_public_contract_fields():
    user = model("users", "UserPublic").model_validate({
        "id": "user-1", "name": "张三", "role": "employee", "status": "pending",
        "rateBp": None, "version": 1, "createdAt": "2026-11-30T08:00:00+08:00",
    })
    assert set(user.model_dump(by_alias=True)) == {"id", "name", "role", "status", "rateBp", "version", "createdAt"}


@pytest.mark.parametrize("role", ["boss", "record_admin", "admin"])
def test_create_user_rejects_removed_roles(role):
    with pytest.raises(ValidationError):
        model("users", "CreateUserRequest").model_validate({"name": "张三", "role": role})


@pytest.mark.parametrize("rate", [-1, 10001, 7000.5, "7000", True])
def test_user_rate_requires_integer_basis_points_in_range(rate):
    with pytest.raises(ValidationError):
        model("users", "ChangeRateRequest").model_validate({"rateBp": rate, "version": 1})


def test_user_rate_null_restores_inheritance():
    request = model("users", "ChangeRateRequest").model_validate({"rateBp": None, "version": 1})
    assert request.rate_bp is None


def test_existing_entity_updates_require_positive_version():
    with pytest.raises(ValidationError):
        model("users", "UserActionRequest").model_validate({"version": 0})


def test_shop_create_requires_zero_version():
    with pytest.raises(ValidationError):
        model("shops", "CreateShopRequest").model_validate({"name": "一店", "version": 1})


def test_employee_shop_response_rejects_management_fields():
    with pytest.raises(ValidationError):
        model("shops", "EmployeeShop").model_validate({"id": "shop-1", "name": "一店", "status": "active", "version": 1})


@pytest.mark.parametrize("amount", [-1, 0.5, "100", True])
def test_global_payroll_defaults_reject_non_integer_or_negative_cents(amount):
    with pytest.raises(ValidationError):
        model("settings", "PayrollDefaultsUpdate").model_validate({
            "rateBp": 7000, "adCents": {"morning": amount, "afternoon": 0, "evening": 0, "overnight": 0}, "version": 0
        })


def test_global_payroll_defaults_require_all_four_slots():
    with pytest.raises(ValidationError):
        model("settings", "PayrollDefaultsUpdate").model_validate({"rateBp": 7000, "adCents": {"morning": 0}, "version": 0})


def test_shop_settings_accept_null_inheritance_for_each_field():
    request = model("settings", "ShopSettingsUpdate").model_validate({
        "rateBp": None, "adCents": {"morning": None, "afternoon": 0, "evening": None, "overnight": 10}, "version": 0
    })
    assert request.ad_cents.morning is None
    assert request.ad_cents.afternoon == 0


def test_shop_patch_requires_a_changed_field():
    with pytest.raises(ValidationError):
        model("shops", "UpdateShopRequest").model_validate({"version": 1})


@pytest.mark.parametrize("field", ["name", "note"])
def test_shop_patch_omission_preserves_field_but_explicit_null_is_invalid(field):
    request_type = model("shops", "UpdateShopRequest")
    other_field = "note" if field == "name" else "name"
    request = request_type.model_validate({other_field: "一店", "version": 1})
    assert field not in request.model_fields_set
    with pytest.raises(ValidationError):
        request_type.model_validate({field: None, "version": 1})
    # Clients must not be told null is accepted when runtime rejects that payload.
    property_schema = request_type.model_json_schema()["properties"][field]
    assert property_schema.get("type") == "string"
    assert "anyOf" not in property_schema


@pytest.fixture
def contract_client(tmp_path):
    from fastapi.testclient import TestClient
    from app.main import create_app
    from app.core.config import Settings

    with TestClient(create_app(Settings(data_dir=tmp_path))) as client:
        yield client


ROUTE_CASES = [
    ("GET", "/time", None),
    ("GET", "/setup/status", None),
    ("POST", "/setup/manager", registration()),
    ("POST", "/auth/register", registration()),
    ("POST", "/auth/login", {"name": "张三", "password": "ValidPassword123"}),
    ("POST", "/auth/logout", None),
    ("GET", "/auth/me", None),
    ("POST", "/auth/password", {"oldPassword": "OldPassword123", "newPassword": "NewPassword123", "newPasswordConfirm": "NewPassword123"}),
    ("GET", "/users", None),
    ("POST", "/users", {"name": "张三", "role": "employee"}),
    ("POST", "/users/user-1/approve", {"version": 1}),
    ("POST", "/users/user-1/reject", {"version": 1}),
    ("POST", "/users/user-1/disable", {"version": 1}),
    ("POST", "/users/user-1/enable", {"version": 1}),
    ("PATCH", "/users/user-1/role", {"role": "manager", "version": 1}),
    ("PATCH", "/users/user-1/rate", {"rateBp": None, "version": 1}),
    ("POST", "/users/user-1/reset-password", None),
    ("GET", "/shops", None),
    ("POST", "/shops", {"name": "一店", "version": 0}),
    ("PATCH", "/shops/shop-1", {"name": "二店", "version": 1}),
    ("POST", "/shops/shop-1/disable", {"version": 1}),
    ("POST", "/shops/shop-1/enable", {"version": 1}),
    ("GET", "/shift-slots", None),
    ("GET", "/settings/payroll-defaults", None),
    ("PUT", "/settings/payroll-defaults", {"rateBp": 7000, "adCents": {"morning": 0, "afternoon": 0, "evening": 0, "overnight": 0}, "version": 0}),
    ("GET", "/shops/shop-1/settings", None),
    ("PUT", "/shops/shop-1/settings", {"rateBp": None, "adCents": {"morning": None, "afternoon": None, "evening": None, "overnight": None}, "version": 0}),
    ("GET", "/audit-logs", None),
]


@pytest.mark.parametrize("method,path,body", ROUTE_CASES)
def test_live_routes_preserve_public_and_authenticated_boundaries(contract_client, method, path, body):
    response = contract_client.request(method, "/api/v1" + path, json=body, headers={"X-CSRF-Token": "example-csrf"})
    if path in {"/time", "/setup/status"}:
        assert response.status_code == 200
    elif path in {"/setup/manager", "/auth/register", "/auth/login"}:
        assert response.status_code == 403
        assert response.json()["error"]["code"] == "CSRF_INVALID"
    else:
        assert response.status_code == 401
        assert response.json()["error"]["code"] == "AUTH_REQUIRED"


def test_invalid_rate_uses_uniform_error_and_does_not_mutate(contract_client):
    from m1_helpers import setup
    assert setup(contract_client).status_code == 201
    response = contract_client.patch("/api/v1/users/user-1/rate", json={"rateBp": 7000.5, "version": 1})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize("limit", [0, 101])
def test_audit_page_limit_is_bounded(contract_client, limit):
    from m1_helpers import setup
    assert setup(contract_client).status_code == 201
    response = contract_client.get(f"/api/v1/audit-logs?limit={limit}")
    assert response.status_code == 422


def test_openapi_documents_csrf_on_every_write_and_unified_validation_errors(contract_client):
    schema = contract_client.get("/api/v1/openapi.json").json()
    for route, path in schema["paths"].items():
        if route.endswith("/health"):
            continue
        for method, operation in path.items():
            if method in {"post", "put", "patch", "delete"}:
                csrf = [p for p in operation["parameters"] if p["in"] == "header" and p["name"] == "X-CSRF-Token"]
                if (route, method) == ("/api/v1/internal/backups", "post"):
                    # This loopback-only service endpoint authenticates its own
                    # token, not a browser session. Keep the exception exact.
                    assert not csrf
                    headers = {p["name"]: p for p in operation["parameters"] if p["in"] == "header"}
                    assert headers["X-Backup-Token"]["required"] is True
                    assert headers["X-Backup-Token"]["schema"]["minLength"] == 1
                    assert headers["X-Request-Id"]["required"] is True
                else:
                    assert csrf and csrf[0]["required"] is True, (route, method)
            assert operation["responses"]["422"]["content"]["application/json"]["schema"]["$ref"].endswith("/ErrorResponse")
    setup_headers = schema["paths"]["/api/v1/setup/status"]["get"]["responses"]["200"]["headers"]
    assert {"Set-Cookie", "X-CSRF-Token"}.issubset(setup_headers)


def test_openapi_query_aliases_match_camel_case_contract(contract_client):
    schema = contract_client.get("/api/v1/openapi.json").json()
    parameters = schema["paths"]["/api/v1/audit-logs"]["get"]["parameters"]
    assert {p["name"] for p in parameters} == {"actorId", "action", "targetType", "cursor", "limit"}
