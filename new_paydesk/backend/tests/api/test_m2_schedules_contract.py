"""M2 R1 schedule contracts: validation, authorization and privacy boundaries."""
import pytest
from pydantic import ValidationError

from m1_helpers import create_user, login


CREATE = {
    "date": "2026-12-01", "slot": "morning", "employeeId": "employee-1",
    "shopIds": ["shop-1"], "reason": "安排值班",
}
ROUTES = [
    ("GET", "/schedules", None),
    ("GET", "/schedules/week", None),
    ("GET", "/schedules/history?date=2026-12-01", None),
    ("POST", "/schedules", CREATE),
    ("PATCH", "/schedules/shift-1", {**CREATE, "version": 1}),
    ("POST", "/schedules/shift-1/cancel", {"version": 1, "reason": "取消值班"}),
]


@pytest.mark.parametrize("method,path,body", ROUTES)
def test_schedule_authorized_contract_returns_real_results(client, manager, method, path, body):
    from contextlib import closing
    from app.core.db import connect_db

    employee = create_user(client)
    shop = client.post('/api/v1/shops', json={'name': '契约测试店', 'version': 0}).json()['shop']
    if body and 'employeeId' in body:
        body = {**body, 'employeeId': employee['id'], 'shopIds': [shop['id']]}
    if 'shift-1' in path:
        import json
        with closing(connect_db(client.app.state.settings.db_path)) as connection:
            connection.execute('INSERT INTO schedules(id,date,slot,employee_id,shop_ids_json,created_at,updated_at) VALUES (?,?,?,?,?,0,0)',
                               ('shift-1', CREATE['date'], CREATE['slot'], employee['id'], json.dumps([shop['id']])))
    response = client.request(method, "/api/v1" + path, json=body,
                              headers={"X-Request-Id": "req-schedule-contract-01"})
    assert response.status_code == (201 if method == 'POST' and path == '/schedules' else 200), response.text
    if method != 'GET':
        assert response.json()['schedule']['employeeId'] == employee['id']


@pytest.mark.parametrize("method,path,body", ROUTES)
def test_schedule_contract_requires_session_before_validation(client, method, path, body):
    response = client.request(method, "/api/v1" + path, json=body)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "AUTH_REQUIRED"


@pytest.mark.parametrize("method,path,body", ROUTES[3:])
def test_schedule_write_contract_requires_bound_csrf(client, manager, method, path, body):
    del client.headers["X-CSRF-Token"]
    response = client.request(method, "/api/v1" + path, json=body,
                              headers={"X-Request-Id": "req-schedule-contract-01"})
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "CSRF_INVALID"


@pytest.mark.parametrize("method,path,body", ROUTES[3:])
def test_employee_cannot_mutate_schedule(client, manager, method, path, body):
    employee = create_user(client)
    assert login(client, employee["name"]).status_code == 200
    response = client.request(method, "/api/v1" + path, json=body,
                              headers={"X-Request-Id": "req-schedule-contract-01"})
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"


@pytest.mark.parametrize("changes", [
    {"date": "2026-02-30"}, {"date": "20261201"}, {"date": "2026-2-01"},
    {"slot": "night"}, {"employeeId": ""}, {"shopIds": []},
    {"shopIds": ["s", "s"]}, {"shopIds": [str(i) for i in range(101)]},
    {"reason": ""}, {"reason": " "}, {"reason": "理" * 501},
    {"date": "9999-12-31", "slot": "overnight"}, {"requestId": "req-should-be-header"},
])
def test_schedule_create_rejects_invalid_payload_before_placeholder(client, manager, changes):
    response = client.post("/api/v1/schedules", json={**CREATE, **changes},
                           headers={"X-Request-Id": "req-schedule-contract-01"})
    assert response.status_code == 422, response.text
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize("path", [
    "/schedules?date=2026-02-30", "/schedules?slot=night",
    "/schedules?startDate=2026-12-01&endDate=2026-11-30",
    "/schedules?startDate=2026-12-01&endDate=2027-02-01",
    "/schedules?date=2026-12-01&startDate=2026-12-01",
    "/schedules?startDate=2026-12-01", "/schedules?shopId=",
    "/schedules/week?date=9999-12-31", "/schedules/week?date=bad",
    "/schedules/history", "/schedules/history?date=bad",
])
def test_schedule_query_rejects_invalid_filters(client, manager, path):
    response = client.get("/api/v1" + path)
    assert response.status_code == 422, response.text


def test_schedule_query_allows_sixty_two_inclusive_days(client, manager):
    response = client.get("/api/v1/schedules?startDate=2026-12-01&endDate=2027-01-31&includeHistorical=false")
    assert response.status_code == 200


def test_schedule_openapi_separates_employee_fields_and_discriminates_lists(client):
    document = client.get("/api/v1/openapi.json").json()
    schemas = document["components"]["schemas"]
    assert "EmployeeScheduleItem" in schemas
    employee = schemas["EmployeeScheduleItem"]["properties"]
    assert set(employee) == {
        "id", "date", "slot", "employeeId", "employeeName", "shopIds", "shopNames", "status",
        "isHistorical", "version", "workStarted", "shopCheckins", "startsAt", "endsAt",
    }
    assert "严禁" in employee["workStarted"]["description"]
    assert {"wageDisplay", "historyDigest", "legacyEmployeeId", "historyWages", "sourceRowCount"}.issubset(
        schemas["ManagerScheduleItem"]["properties"])
    for path in ("/schedules", "/schedules/week"):
        response = document["paths"]["/api/v1" + path]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
        assert response["discriminator"]["propertyName"] == "role"
    assert "requestId" not in schemas["CreateScheduleRequest"]["properties"]
    assert "reason" in schemas["CreateScheduleRequest"]["required"]


def test_schedule_models_preserve_lock_checkin_independence_and_reject_sensitive_extras(client):
    assert "EmployeeScheduleItem" in client.get("/api/v1/openapi.json").json()["components"]["schemas"]
    from app.schemas.schedules import EmployeeScheduleItem, ManagerScheduleItem

    row = {
        "id": "shift-1", "date": "2026-12-01", "slot": "morning", "employeeId": "employee-1",
        "employeeName": "测试员工", "shopIds": ["shop-1"], "shopNames": ["一店"], "status": "active",
        "isHistorical": False, "version": 1, "workStarted": True,
        "shopCheckins": [{"shopId": "shop-1", "shopName": "一店", "checkedIn": False, "enteredAt": None}],
        "startsAt": "2026-12-01T06:00:00+08:00", "endsAt": "2026-12-01T13:00:00+08:00",
    }
    result = EmployeeScheduleItem.model_validate(row).model_dump(by_alias=True)
    assert result["workStarted"] is True and result["shopCheckins"][0]["checkedIn"] is False
    for key, value in {"wageDisplay": None, "historyDigest": "internal", "historyWages": {"shop-1": 99}}.items():
        with pytest.raises(ValidationError):
            EmployeeScheduleItem.model_validate({**row, key: value})
    manager_row = ManagerScheduleItem.model_validate({
        **row, "wageDisplay": {"bookingShopId": "shop-1", "amountCents": -125, "stale": False},
        "historyWages": {"shop-1": -125},
    })
    assert manager_row.wage_display.amount_cents == -125
