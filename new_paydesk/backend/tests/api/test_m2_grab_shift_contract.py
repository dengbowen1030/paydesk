"""Locked grab/shift transport contracts exercised against live business handlers."""
from m1_helpers import create_user, db_rows, login


REQUEST_ID = "req-m2-contract-0001"


def plan_body():
    return {
        "name": "十二月抢班", "startDate": "2026-12-10", "endDate": "2026-12-11",
        "rounds": [
            {"opens": "2026-12-01T10:00", "closes": "2026-12-01T11:00", "quota": 1},
            {"opens": "2026-12-02T10:00", "closes": "2026-12-02T11:00", "quota": 2},
            {"opens": "2026-12-03T10:00", "closes": "2026-12-03T11:00", "quota": 3},
        ],
        "cells": [{"date": "2026-12-10", "slot": "morning", "shopId": "shop-1", "capacity": 1}],
        "reason": "准备排班",
    }


def change_body(kind="withdraw"):
    body = {"kind": kind, "sourceId": "shift-1", "sourceVersion": 1,
            "shopIds": ["shop-1"], "reason": "调整安排"}
    if kind in {"transfer", "swap"}:
        body["recipientId"] = "employee-2"
    if kind == "swap":
        body.update(targetId="shift-2", targetVersion=1, targetShopIds=["shop-2"])
    return body


def write_cases():
    return [
        ("post", "/grab-plans", plan_body(), "manager"),
        ("put", "/grab-plans/plan-1", {**plan_body(), "version": 1}, "manager"),
        ("post", "/grab-plans/plan-1/close", {"version": 1, "reason": "提前关闭"}, "manager"),
        ("post", "/grab-plans/plan-1/claims", {"version": 1, "date": "2026-12-10", "slot": "morning", "shopIds": ["shop-1"]}, "employee"),
        ("post", "/shift-changes", change_body(), "employee"),
        *[("post", f"/shift-changes/change-1/{action}", {"version": 1, "reason": "确认操作"}, "employee")
          for action in ("cancel", "accept", "reject")],
    ]


def assert_error(response, status, code):
    assert response.status_code == status, response.text
    assert response.json()["error"]["code"] == code


def test_grab_and_shift_routes_require_real_session_before_validation(client):
    for path in ("/grab-plans", "/shift-changes", "/shift-changes/colleagues/employee-2/shifts"):
        assert_error(client.get("/api/v1" + path), 401, "AUTH_REQUIRED")
    for method, path, body, _role in write_cases():
        assert_error(client.request(method, "/api/v1" + path, json=body), 401, "AUTH_REQUIRED")


def test_grab_and_shift_manager_boundaries_and_csrf(client, manager):
    client.headers["X-Request-Id"] = REQUEST_ID
    for path in ("/grab-plans", "/shift-changes"):
        response = client.get("/api/v1" + path)
        assert response.status_code == 200, response.text
        assert response.json()["role"] == "manager"
    assert_error(client.get("/api/v1/shift-changes/colleagues/employee-2/shifts"), 403, "FORBIDDEN")
    for method, path, body, role in write_cases():
        response = client.request(method, "/api/v1" + path, json=body)
        if role != "manager":
            assert_error(response, 403, "FORBIDDEN")
        elif path == "/grab-plans":
            assert_error(response, 422, "VALIDATION_ERROR")  # Referenced shop is absent.
        else:
            assert_error(response, 404, "NOT_FOUND")
    client.headers.pop("X-CSRF-Token")
    for method, path, body, _role in write_cases():
        assert_error(client.request(method, "/api/v1" + path, json=body), 403, "CSRF_INVALID")
    for table in ("grab_plans", "grab_units", "shift_requests", "idempotency_keys"):
        assert db_rows(client, f"SELECT COUNT(*) AS n FROM {table}")[0]["n"] == 0


def test_grab_and_shift_employee_boundaries_and_request_headers(client, manager):
    create_user(client)
    assert login(client, "测试员工").status_code == 200
    client.headers["X-Request-Id"] = REQUEST_ID
    for path in ("/grab-plans", "/shift-changes"):
        response = client.get("/api/v1" + path)
        assert response.status_code == 200, response.text
        assert response.json()["role"] == "employee"
    assert_error(client.get("/api/v1/shift-changes/colleagues/employee-2/shifts"), 404, "NOT_FOUND")
    for method, path, body, role in write_cases():
        response = client.request(method, "/api/v1" + path, json=body)
        assert_error(response, 404 if role == "employee" else 403,
                     "NOT_FOUND" if role == "employee" else "FORBIDDEN")
    employee_cases = [case for case in write_cases() if case[3] == "employee"]
    client.headers.pop("X-Request-Id")
    for method, path, body, _role in employee_cases:
        assert_error(client.request(method, "/api/v1" + path, json=body), 422, "VALIDATION_ERROR")
    for bad_id in ("short", "x" * 129, "req-has spaces-0001", "req-control-\t-0001"):
        client.headers["X-Request-Id"] = bad_id
        for method, path, body, _role in employee_cases:
            assert_error(client.request(method, "/api/v1" + path, json=body), 422, "VALIDATION_ERROR")


def test_grab_plan_rejects_invalid_shapes_before_business_checks(client, manager):
    client.headers["X-Request-Id"] = REQUEST_ID
    mutations = [
        {"name": ""}, {"name": " "}, {"name": "名" * 81},
        {"startDate": "2026-02-30"}, {"endDate": "2026-12-09"}, {"endDate": "2027-01-10"},
        {"rounds": plan_body()["rounds"][:2]}, {"rounds": plan_body()["rounds"] * 2},
        {"cells": []}, {"cells": plan_body()["cells"] * 2}, {"cells": plan_body()["cells"] * 2001},
        {"reason": ""}, {"reason": " "}, {"reason": "原" * 501}, {"requestId": REQUEST_ID},
    ]
    for update in mutations:
        assert_error(client.post("/api/v1/grab-plans", json={**plan_body(), **update}), 422, "VALIDATION_ERROR")
    for quota in (-1, 1001, True, 1.5, "1"):
        body = plan_body()
        body["rounds"][0]["quota"] = quota
        assert_error(client.post("/api/v1/grab-plans", json=body), 422, "VALIDATION_ERROR")
    for capacity in (-1, 1001, True, 1.5, "1"):
        body = plan_body()
        body["cells"][0]["capacity"] = capacity
        assert_error(client.post("/api/v1/grab-plans", json=body), 422, "VALIDATION_ERROR")
    for value in ("2026-12-01T10:00:00", "2026-12-01T10:00Z", "2026-02-30T10:00", "2026-12-01T25:00"):
        body = plan_body()
        body["rounds"][0]["opens"] = value
        assert_error(client.post("/api/v1/grab-plans", json=body), 422, "VALIDATION_ERROR")


def test_grab_plan_rejects_overlapping_rounds_and_out_of_range_cells(client, manager):
    client.headers["X-Request-Id"] = REQUEST_ID
    bodies = []
    body = plan_body()
    body["rounds"][0]["closes"] = body["rounds"][0]["opens"]
    bodies.append(body)
    body = plan_body()
    body["rounds"][1]["opens"] = body["rounds"][0]["opens"]
    bodies.append(body)
    body = plan_body()
    body["rounds"][2]["closes"] = "2026-12-10T00:01"
    bodies.append(body)
    body = plan_body()
    body["cells"][0]["date"] = "2026-12-12"
    bodies.append(body)
    for body in bodies:
        assert_error(client.post("/api/v1/grab-plans", json=body), 422, "VALIDATION_ERROR")
    body = plan_body()
    body["endDate"] = "2027-01-09"  # Exactly 31 inclusive days is allowed.
    body["rounds"][1]["opens"] = body["rounds"][0]["closes"]
    body["rounds"][2]["closes"] = "2026-12-10T00:00"
    assert_error(client.post("/api/v1/grab-plans", json=body), 422, "VALIDATION_ERROR")  # Missing shop.


def test_claim_and_shift_change_inputs_validate_lists_versions_and_kind(client, manager):
    create_user(client)
    assert login(client, "测试员工").status_code == 200
    client.headers["X-Request-Id"] = REQUEST_ID
    claim = write_cases()[3][2]
    for update in ({"version": True}, {"version": 0}, {"version": "1"}, {"date": "2026-02-30"},
                   {"slot": "bad"}, {"shopIds": []}, {"shopIds": ["shop-1"] * 2},
                   {"shopIds": [f"shop-{i}" for i in range(101)]}, {"requestId": REQUEST_ID}):
        assert_error(client.post("/api/v1/grab-plans/plan-1/claims", json={**claim, **update}), 422, "VALIDATION_ERROR")
    for kind in ("withdraw", "transfer", "swap"):
        assert_error(client.post("/api/v1/shift-changes", json=change_body(kind)), 404, "NOT_FOUND")
    invalid = [
        {**change_body(), "recipientId": "employee-2"},
        {**change_body(), "targetId": "shift-2"},
        {**change_body("transfer"), "recipientId": None},
        {**change_body("transfer"), "targetVersion": 1},
        {**change_body("swap"), "targetId": None},
        {**change_body("swap"), "targetId": "shift-1"},
        {**change_body("swap"), "targetVersion": None},
        {**change_body("swap"), "targetShopIds": []},
        {**change_body("swap"), "targetShopIds": ["shop-2", "shop-2"]},
        {**change_body(), "sourceVersion": True},
        {**change_body(), "shopIds": ["shop-1", "shop-1"]},
        {**change_body(), "reason": " "}, {**change_body(), "requestId": REQUEST_ID},
    ]
    for body in invalid:
        assert_error(client.post("/api/v1/shift-changes", json=body), 422, "VALIDATION_ERROR")
    for action in ("cancel", "accept", "reject"):
        for body in ({"version": True, "reason": "确认"}, {"version": 1, "reason": ""}):
            assert_error(client.post(f"/api/v1/shift-changes/change-1/{action}", json=body), 422, "VALIDATION_ERROR")


def test_shift_change_query_and_colleague_path_validation(client, manager):
    assert_error(client.get("/api/v1/shift-changes?status=unknown"), 422, "VALIDATION_ERROR")
    assert_error(client.get("/api/v1/shift-changes?kind=unknown"), 422, "VALIDATION_ERROR")
    response = client.get("/api/v1/shift-changes?status=pending&kind=swap")
    assert response.status_code == 200, response.text
    assert response.json()["role"] == "manager"
    create_user(client)
    assert login(client, "测试员工").status_code == 200
    assert_error(client.get("/api/v1/shift-changes/colleagues/" + "x" * 129 + "/shifts"), 422, "VALIDATION_ERROR")


def test_grab_and_shift_openapi_has_discriminators_and_employee_privacy(client):
    schema = client.get("/api/v1/openapi.json").json()
    definitions = schema["components"]["schemas"]
    assert "EmployeeGrabPlanItem" in definitions
    assert set(definitions["EmployeeGrabCell"]["properties"]) == {
        "date", "slot", "shopId", "shopName", "capacity", "used", "remaining", "mine", "shopActive",
    }
    assert "assignees" in definitions["ManagerGrabCell"]["properties"]
    assert "events" not in definitions["EmployeeGrabPlanItem"]["properties"]
    assert "events" in definitions["ManagerGrabPlanItem"]["properties"]
    used = definitions["EmployeeGrabPlanItem"]["properties"]["myUsedByRound"]
    assert (used["minItems"], used["maxItems"]) == (3, 3)
    for path in ("/grab-plans", "/shift-changes"):
        response = schema["paths"]["/api/v1" + path]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
        assert response["discriminator"]["propertyName"] == "role"
        assert set(response["discriminator"]["mapping"]) == {"employee", "manager"}
    assert {"myEligibleShifts", "colleagues"} <= set(definitions["EmployeeShiftChangesResponse"]["properties"])
    assert not {"myEligibleShifts", "colleagues"} & set(definitions["ManagerShiftChangesResponse"]["properties"])
    for name in ("SaveGrabPlanRequest", "ClaimGrabShiftRequest", "CreateShiftChangeRequest", "RespondShiftChangeRequest"):
        assert "requestId" not in definitions[name]["properties"]
    accept = schema["paths"]["/api/v1/shift-changes/{id}/accept"]["post"]
    assert "invalid" in accept["description"] and "200" in accept["description"]
