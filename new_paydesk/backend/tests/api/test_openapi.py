"""M1 through M4 HTTP/OpenAPI boundaries, separate from deferred business tests."""
import json

import pytest

from fastapi.testclient import TestClient


def assert_public_property_names(schemas):
    # WecomRoutes is a map keyed by the existing notification topics. These
    # keys also appear in persisted routes and must survive a JSON round trip.
    topics = {"refund", "salary_transfer", "review_extras", "daily_summary", "alert"}
    routes = schemas["WecomRoutes"]
    assert set(routes["properties"]) == set(routes["required"]) == topics
    for name, schema in schemas.items():
        if name != "WecomRoutes":
            for field in schema.get("properties", {}):
                assert "_" not in field, (name, field)


M2_PATHS = {
    "/schedules": {"get", "post"}, "/schedules/week": {"get"},
    "/schedules/history": {"get"}, "/schedules/{id}": {"patch"},
    "/schedules/{id}/cancel": {"post"},
    "/grab-plans": {"get", "post"}, "/grab-plans/{id}": {"put"},
    "/grab-plans/{id}/close": {"post"}, "/grab-plans/{id}/claims": {"post"},
    "/shift-changes": {"get", "post"},
    "/shift-changes/colleagues/{id}/shifts": {"get"},
    "/shift-changes/{id}/cancel": {"post"},
    "/shift-changes/{id}/accept": {"post"},
    "/shift-changes/{id}/reject": {"post"},
}
M2_IDEMPOTENT_WRITES = {
    ("/schedules", "post"), ("/grab-plans", "post"),
    ("/grab-plans/{id}/claims", "post"), ("/shift-changes", "post"),
    ("/shift-changes/{id}/cancel", "post"),
    ("/shift-changes/{id}/accept", "post"),
    ("/shift-changes/{id}/reject", "post"),
}
M2_CONFLICT_CODES = (
    "SCHEDULE_CONFLICT", "SCHEDULE_LOCKED", "GRAB_PLAN_OVERLAP", "GRAB_PLAN_LOCKED",
    "GRAB_NOT_OPEN", "GRAB_QUOTA_EXCEEDED", "GRAB_CAPACITY_FULL",
    "SHIFT_CHANGE_CONFLICT", "SHIFT_CHANGE_NOT_ELIGIBLE",
)
M3_PATHS = {
    "/handoff/workspace": {"get"}, "/handoff/check-in": {"post"},
    "/handoff/records": {"get"}, "/shifts/{shiftId}/proofs": {"get"},
    "/proofs/upload": {"post"}, "/proofs/save-batch": {"post"},
    "/proofs/files/{fileId}": {"get"},
    "/shifts/{shiftId}/business-entries": {"get"},
    "/shifts/{shiftId}/business-targets": {"get"},
    "/business-entries/upload": {"post"}, "/business-entries/{entryId}": {"put"},
    "/business-entries/{entryId}/withdraw": {"post"},
    "/business-entries/files/{fileId}": {"get"},
    "/chat/shops": {"get"}, "/chat/messages": {"get", "post"},
    "/chat/upload": {"post"}, "/chat/files/{fileId}": {"get"},
}


M4_PATHS = {
    "/reviews/overview": {"get"}, "/shifts/{shiftId}/review": {"get"},
    "/shifts/{shiftId}/reviews/shops/{shopId}": {"put"},
    "/business-entries/{entryId}/review": {"post"},
    "/formulas": {"get", "post"}, "/formulas/{id}/set-default": {"post"},
    "/formulas/{id}/archive": {"post"}, "/formulas/evaluate": {"post"},
    "/payroll/overview": {"get"}, "/payroll/monthly": {"get"},
    "/shifts/{shiftId}/payroll": {"get"},
    "/shifts/{shiftId}/payroll/inputs": {"put"},
    "/shifts/{shiftId}/payroll/snapshots": {"post"},
    "/adjustments": {"get", "post"}, "/adjustments/{id}": {"patch"},
    "/adjustments/{id}/void": {"post"}, "/wages": {"get"},
    "/wages/{month}/employees/{employeeId}": {"get"},
    "/wages/confirm": {"post"}, "/wages/statements/{id}/publish": {"post"},
    "/wages/statements/{id}/cancel": {"post"},
    "/wages/statements/{id}/payments": {"post"},
    "/wages/statements/{id}/payments/{paymentId}/void": {"post"},
}


M5_PATHS = {
    "/daily-ledgers": {"get", "post"}, "/daily-ledgers/{id}": {"patch"},
    "/daily-ledgers/{id}/void": {"post"}, "/daily-ledgers/{id}/restore": {"post"},
    "/expenses": {"get", "post"}, "/expenses/{id}": {"patch"}, "/expenses/{id}/void": {"post"},
    "/month-fees": {"get"}, "/month-fees/{shopId}/{month}": {"put"}, "/profit-reports": {"get"},
    "/imports": {"get"}, "/imports/preview": {"post"}, "/imports/{id}": {"get"},
    "/imports/{id}/commit": {"post"}, "/imports/{id}/original": {"post"},
    "/imports/{id}/reconciliation": {"get"},
    "/manual-shifts": {"get", "post"}, "/manual-shifts/{id}": {"get", "patch"},
    "/backups": {"get", "post"}, "/backups/{id}": {"get"}, "/backups/{id}/download": {"post"},
    "/backups/restore/preview": {"post"}, "/backups/restore/{id}/apply": {"post"},
    "/diagnostics": {"post"}, "/internal/backups": {"post"},
}


def test_all_m1_m2_m3_m4_m5_operations_and_uniform_error_envelopes_are_published():
    from app.main import create_app

    schema = create_app().openapi()
    expected = {
        "/health": {"get"}, "/time": {"get"}, "/setup/status": {"get"},
        "/setup/manager": {"post"}, "/auth/register": {"post"},
        "/auth/login": {"post"}, "/auth/logout": {"post"}, "/auth/me": {"get"},
        "/auth/password": {"post"}, "/users": {"get", "post"},
        "/users/{id}/approve": {"post"}, "/users/{id}/reject": {"post"},
        "/users/{id}/disable": {"post"}, "/users/{id}/enable": {"post"},
        "/users/{id}/role": {"patch"}, "/users/{id}/rate": {"patch"},
        "/users/{id}/reset-password": {"post"},
        "/shops": {"get", "post"}, "/shops/{id}": {"patch"},
        "/shops/{id}/disable": {"post"}, "/shops/{id}/enable": {"post"},
        "/shift-slots": {"get"}, "/settings/payroll-defaults": {"get", "put"},
        "/shops/{id}/settings": {"get", "put"}, "/audit-logs": {"get"},
    }
    expected.update(M2_PATHS)
    expected.update(M3_PATHS)
    expected.update(M4_PATHS)
    expected.update(M5_PATHS)
    expected.update({
        '/wecom/config': {'get', 'post'}, '/wecom/bots': {'post'},
        '/wecom/bots/{id}/test': {'post'}, '/wecom/records': {'get'},
        '/wecom/records/{id}/retry': {'post'},
        '/payroll/week': {'get'}, '/payroll/week/confirm': {'post'},
        '/handoff/check-out': {'post'},
        '/schedules/public-week': {'get'}, '/schedules/week/publish': {'post'},
        '/schedules/cell': {'post'}, '/schedules/notifications': {'get'},
        '/schedules/notifications/{notice_id}/read': {'post'},
        '/chat/conversations': {'get'}, '/chat/conversations/{conversationId}/messages': {'get','post'},
        '/chat/conversations/{conversationId}/upload': {'post'},
    })
    assert {path.removeprefix("/api/v1"): set(operations) for path, operations in schema["paths"].items()} == expected
    # M1-M3 includes business withdrawal, 56 paths / 64 operations; M4 adds 23 paths / 25 operations.
    assert len(schema["paths"]) == 120
    assert sum(len(operations) for operations in schema["paths"].values()) == 137
    for path, operations in schema["paths"].items():
        if path.endswith("/health"):
            continue
        for operation in operations.values():
            assert operation["responses"]["422"]["content"]["application/json"]["schema"] == {"$ref": "#/components/schemas/ErrorResponse"}
            assert "501" in operation["responses"]
    assert "email" not in json.dumps(schema).lower()
    roles = [value["enum"] for key, value in schema["components"]["schemas"].items() if key.lower() == "role"]
    assert roles == [["manager", "employee"]]


def test_m2_idempotent_writes_require_header_and_never_body_request_id():
    from app.main import create_app

    schema = create_app().openapi()
    found = set()
    for path, methods in M2_PATHS.items():
        for method in methods:
            operation = schema["paths"]["/api/v1" + path][method]
            for parameter in operation.get("parameters", []):
                if parameter["name"] == "X-Request-Id":
                    found.add((path, method))
                    assert parameter["in"] == "header" and parameter["required"]
                    assert parameter["schema"]["minLength"] == 16
                    assert parameter["schema"]["maxLength"] == 128
                    assert parameter["schema"]["pattern"] == r"^[\x21-\x7E]+$"
    assert found == M2_IDEMPOTENT_WRITES
    for model in schema["components"]["schemas"].values():
        assert "requestId" not in model.get("properties", {})


@pytest.mark.parametrize("code", M2_CONFLICT_CODES)
def test_m2_business_conflicts_are_distinct_public_409_codes(code):
    from app.core.errors import AppError, ERROR_STATUS, ErrorCode
    from app.main import create_app

    schema = create_app().openapi()
    assert schema["x-error-codes"].get(code) == 409
    assert ERROR_STATUS[ErrorCode(code)] == 409
    assert AppError(code, 409, "精确业务原因").code.value == code
    assert schema["x-error-codes"]["VERSION_CONFLICT"] == 409


def test_m2_role_unions_publish_a_discriminator():
    from app.main import create_app

    schema = create_app().openapi()
    assert schema["info"]["title"] == "PayDesk M5 API"
    assert schema["info"]["version"] == "5.0.0"
    for path in ("/schedules", "/schedules/week", "/grab-plans", "/shift-changes"):
        response = schema["paths"]["/api/v1" + path]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
        assert response["discriminator"]["propertyName"] == "role"
        assert set(response["discriminator"]["mapping"]) == {"manager", "employee"}


def test_public_time_works_and_unauthenticated_login_requires_csrf(tmp_path):
    from app.main import create_app
    from app.core.config import Settings

    with TestClient(create_app(Settings(data_dir=tmp_path))) as client:
        assert client.get("/api/v1/time").status_code == 200
        response = client.post("/api/v1/auth/login", json={"name": "张三", "password": "valid-password"}, headers={"X-CSRF-Token": "test-token"})
        assert response.status_code == 403
        assert response.json()["error"]["code"] == "CSRF_INVALID"
        assert "set-cookie" not in response.headers


def test_all_write_contracts_require_csrf_header():
    from app.main import create_app

    schema = create_app().openapi()
    for path, operations in schema["paths"].items():
        for method, operation in operations.items():
            if method in {"post", "put", "patch", "delete"}:
                headers = [p for p in operation.get("parameters", []) if p.get("in") == "header"]
                if path == "/api/v1/internal/backups":
                    assert any(p["name"] == "X-Backup-Token" and p.get("required") for p in headers)
                    continue
                assert any(p["name"].lower() == "x-csrf-token" and p.get("required") for p in headers)
