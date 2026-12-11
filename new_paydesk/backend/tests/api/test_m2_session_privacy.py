"""Session responses never expose personnel-only commission overrides."""
import pytest

from m1_helpers import PASSWORD, bootstrap, create_user, login, setup


SESSION_FIELDS = {"id", "name", "role", "status", "version", "createdAt"}


def test_first_manager_session_omits_commission_field(client):
    response = setup(client)

    assert response.status_code == 201, response.text
    assert set(response.json()["user"]) == SESSION_FIELDS


def test_registered_employee_response_omits_commission_field(client, manager):
    bootstrap(client)
    response = client.post("/api/v1/auth/register", json={
        "name": "会话隐私员工", "password": PASSWORD, "passwordConfirm": PASSWORD,
    })

    assert response.status_code == 201, response.text
    assert set(response.json()["user"]) == SESSION_FIELDS
    assert response.json()["user"]["status"] == "pending"


@pytest.mark.parametrize("endpoint", ["login", "me", "password"])
def test_employee_session_hides_non_null_rate_and_manager_can_still_read_it(client, manager, endpoint):
    employee = create_user(client, name="专属提成员工")
    changed = client.patch(f"/api/v1/users/{employee['id']}/rate", json={
        "version": employee["version"], "rateBp": 7000,
    })
    assert changed.status_code == 200, changed.text
    assert changed.json()["user"]["rateBp"] == 7000

    response = login(client, employee["name"])
    assert response.status_code == 200, response.text
    if endpoint == "me":
        response = client.get("/api/v1/auth/me")
    elif endpoint == "password":
        response = client.post("/api/v1/auth/password", json={
            "oldPassword": PASSWORD,
            "newPassword": "ChangedPassword123",
            "newPasswordConfirm": "ChangedPassword123",
        })

    assert response.status_code == 200, response.text
    user = response.json()["user"]
    assert "rateBp" not in user
    assert set(user) == SESSION_FIELDS
    assert user["id"] == employee["id"]

    assert login(client, manager["user"]["name"]).status_code == 200
    personnel = client.get("/api/v1/users")
    assert personnel.status_code == 200, personnel.text
    managed_employee = next(item for item in personnel.json()["items"] if item["id"] == employee["id"])
    assert managed_employee["rateBp"] == 7000


def test_openapi_session_user_contract_and_examples_hide_commission(client):
    schemas = client.app.openapi()["components"]["schemas"]

    for response_name in ("AuthResponse", "RegisterResponse"):
        user = schemas[response_name]["properties"]["user"]
        assert user["$ref"] == "#/components/schemas/SessionUserPublic"
        assert all("rateBp" not in example for example in user["examples"])
    assert set(schemas["SessionUserPublic"]["properties"]) == SESSION_FIELDS
    assert "rateBp" in schemas["UserPublic"]["properties"]
