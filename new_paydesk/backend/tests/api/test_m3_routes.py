"""Locked M3 transport gates and implemented empty-state/error behavior."""
from contextlib import closing

import pytest

from app.core.db import connect_db
from m1_helpers import create_user, login
from m3_helpers import image_bytes


REQUEST_ID = "req-m3-contract-0001"
ENTRY_ID = "business-entry-0001"


def business_body():
    return {"version": 0, "sourceShiftId": "shift-1", "shopId": "shop-1", "type": "refund",
            "amountCents": 1234, "occurredAt": "2026-12-02T06:00:00+08:00",
            "attributionMode": "window", "targetEmployeeId": "employee-1",
            "targetShiftId": "shift-2", "fileIds": ["file-1"]}


READ_PATHS = [
    "/handoff/workspace", "/handoff/records", "/shifts/shift-1/proofs", "/proofs/files/file-1",
    "/shifts/shift-1/business-entries",
    "/shifts/shift-1/business-targets?shopId=shop-1&date=2026-12-02",
    "/business-entries/files/file-1", "/chat/shops", "/chat/messages", "/chat/files/file-1",
]


def write_cases():
    return [
        ("POST", "/handoff/check-in", {"json": {"shiftId": "shift-1", "shopIds": ["shop-1"]}}),
        ("POST", "/handoff/check-out", {"json": {"shiftId": "shift-1", "shopIds": ["shop-1"]}}),
        ("POST", "/proofs/save-batch", {"json": {"shiftId": "shift-1", "phase": "start", "items": [
            {"shopId": "shop-1", "version": 0, "mainFileId": "file-1", "extraFileIds": []}]}}),
        ("PUT", f"/business-entries/{ENTRY_ID}", {"json": business_body()}),
        ("POST", f"/business-entries/{ENTRY_ID}/withdraw", {"json": {"version": 1, "reason": "重复提交"}}),
        ("POST", "/chat/messages", {"json": {"shopId": "shop-1", "text": "交接完成"}}),
        ("POST", "/proofs/upload", {"data": {"shiftId": "shift-1", "shopId": "shop-1", "phase": "start"},
                                      "files": {"file": ("proof.png", image_bytes(), "image/png")}}),
        ("POST", "/business-entries/upload", {"data": {"entryId": ENTRY_ID, "sourceShiftId": "shift-1", "shopId": "shop-1"},
                                                "files": {"file": ("business.png", image_bytes(), "image/png")}}),
        ("POST", "/chat/upload", {"data": {"shopId": "shop-1"},
                                    "files": {"file": ("chat.png", image_bytes(), "image/png")}}),
    ]


def assert_error(response, status, code):
    assert response.status_code == status, response.text
    assert response.json()["error"]["code"] == code


def assert_empty_read(response, path, *, employee=False):
    if path in {"/handoff/workspace", "/handoff/records", "/chat/shops", "/chat/messages"}:
        assert response.status_code == 200, response.text
        data = response.json()
        collection = "shifts" if path == "/handoff/workspace" else "bundles" if path == "/handoff/records" else "items"
        assert data[collection] == []
        if path == "/chat/messages" and employee:
            # Approved employees can read the legacy shop aggregate even when
            # no shops exist; the independent general group is not aggregated.
            assert data["accessibleShopIds"] == []
            assert data["sendableShopIds"] == []
    else:
        assert_error(response, 404, "NOT_FOUND")


def test_all_m3_routes_require_real_session(client):
    for path in READ_PATHS:
        assert_error(client.get("/api/v1" + path), 401, "AUTH_REQUIRED")
    for method, path, kwargs in write_cases():
        assert_error(client.request(method, "/api/v1" + path, **kwargs), 401, "AUTH_REQUIRED")


def test_m3_manager_reads_and_writes_preserve_role_and_csrf_gates(client, manager):
    client.headers["X-Request-Id"] = REQUEST_ID
    for path in READ_PATHS:
        assert_empty_read(client.get("/api/v1" + path), path)
    for method, path, kwargs in write_cases():
        response = client.request(method, "/api/v1" + path, **kwargs)
        attendance = path in ("/handoff/check-in", "/handoff/check-out")
        assert_error(response, 403 if attendance else 404, "FORBIDDEN" if attendance else "NOT_FOUND")
    client.headers.pop("X-CSRF-Token")
    for method, path, kwargs in write_cases():
        assert_error(client.request(method, "/api/v1" + path, **kwargs), 403, "CSRF_INVALID")


def test_m3_employee_valid_requests_reach_services_and_request_ids_validate(client, manager):
    create_user(client)
    assert login(client, "测试员工").status_code == 200
    client.headers["X-Request-Id"] = REQUEST_ID
    for path in READ_PATHS:
        assert_empty_read(client.get("/api/v1" + path), path, employee=True)
    for method, path, kwargs in write_cases():
        assert_error(client.request(method, "/api/v1" + path, **kwargs), 404, "NOT_FOUND")
    client.headers.pop("X-Request-Id")
    for method, path, kwargs in write_cases()[:6]:
        assert_error(client.request(method, "/api/v1" + path, **kwargs), 422, "VALIDATION_ERROR")
    for bad_id in ("short", "x" * 129, "req-contains space-01"):
        client.headers["X-Request-Id"] = bad_id
        for method, path, kwargs in write_cases()[:6]:
            assert_error(client.request(method, "/api/v1" + path, **kwargs), 422, "VALIDATION_ERROR")


def test_m3_pending_session_cannot_access_any_business_endpoint(client, manager):
    employee = create_user(client)
    assert login(client, "测试员工").status_code == 200
    with closing(connect_db(client.app.state.settings.db_path)) as connection:
        connection.execute("UPDATE users SET status='pending' WHERE id=?", (employee["id"],))
        connection.commit()
    client.headers["X-Request-Id"] = REQUEST_ID
    for path in READ_PATHS:
        assert_error(client.get("/api/v1" + path), 403, "ACCOUNT_NOT_APPROVED")
    for method, path, kwargs in write_cases():
        assert_error(client.request(method, "/api/v1" + path, **kwargs), 403, "ACCOUNT_NOT_APPROVED")


def test_m3_writes_reject_wrong_csrf_even_with_valid_session(client, manager):
    client.headers["X-CSRF-Token"] = "wrong-csrf-value"
    client.headers["X-Request-Id"] = REQUEST_ID
    for method, path, kwargs in write_cases():
        assert_error(client.request(method, "/api/v1" + path, **kwargs), 403, "CSRF_INVALID")


def test_business_minute_precision_is_valid_and_timezone_overflow_is_422(client, manager):
    client.headers["X-Request-Id"] = REQUEST_ID
    for occurred_at in ("2026-12-02T06:30+08:00", "2026-12-02T23:30Z"):
        assert_error(client.put(f"/api/v1/business-entries/{ENTRY_ID}",
                                json={**business_body(), "occurredAt": occurred_at}), 404, "NOT_FOUND")
    for occurred_at in ("9999-12-31T23:59:59Z", "0001-01-01T00:00:00+14:00"):
        assert_error(client.put(f"/api/v1/business-entries/{ENTRY_ID}",
                                json={**business_body(), "occurredAt": occurred_at}), 422, "VALIDATION_ERROR")


@pytest.mark.parametrize("path", [
    "/handoff/records?date=2026-02-30", "/handoff/records?shopId=", "/handoff/records?date=20261202",
    "/chat/messages?date=2026-02-30", "/chat/messages?shopId=", "/chat/messages?q=" + "x" * 201,
    "/chat/messages?after=0", "/chat/messages?before=-1", "/chat/messages?after=1&before=2",
    "/shifts/shift-1/business-targets", "/shifts/shift-1/business-targets?shopId=shop-1&date=2026-02-30",
    "/shifts/shift-1/business-targets?shopId=shop-1&date=2026-12-02&entryId=short",
    "/shifts/" + "x" * 129 + "/proofs", "/proofs/files/" + "x" * 129,
    "/business-entries/files/" + "x" * 129, "/chat/files/" + "x" * 129,
])
def test_m3_invalid_queries_and_paths_are_422(client, manager, path):
    assert_error(client.get("/api/v1" + path), 422, "VALIDATION_ERROR")


def test_m3_invalid_form_fields_are_422(client, manager):
    for method, path, kwargs in write_cases()[6:]:
        for field in kwargs["data"]:
            invalid = {**kwargs, "data": {**kwargs["data"], field: ""}}
            assert_error(client.request(method, "/api/v1" + path, **invalid), 422, "VALIDATION_ERROR")
        assert_error(client.request(method, "/api/v1" + path, data=kwargs["data"]), 422, "VALIDATION_ERROR")
    assert_error(client.post("/api/v1/proofs/upload", data={"shiftId": "s", "shopId": "p", "phase": "other"},
                             files={"file": ("x.png", b"image", "image/png")}), 422, "VALIDATION_ERROR")


def test_m3_json_validation_is_applied_before_service(client, manager):
    client.headers["X-Request-Id"] = REQUEST_ID
    for update in ({"amountCents": 1.5}, {"amountCents": True}, {"version": "0"},
                   {"occurredAt": "2026-12-02T06:00:00"}, {"fileIds": []},
                   {"attributionMode": "window", "targetEmployeeId": None}, {"requestId": REQUEST_ID}):
        assert_error(client.put(f"/api/v1/business-entries/{ENTRY_ID}", json={**business_body(), **update}),
                     422, "VALIDATION_ERROR")
    assert_error(client.put("/api/v1/business-entries/short", json=business_body()), 422, "VALIDATION_ERROR")
    assert_error(client.post("/api/v1/chat/messages", json={"shopId": "shop-1", "text": " "}), 422, "VALIDATION_ERROR")
