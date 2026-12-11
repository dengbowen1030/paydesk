"""Password setting boundaries stay consistent across employee and manager entry points."""
import pytest

from m1_helpers import PREFIX, PASSWORD, bootstrap, db_rows, login, setup


@pytest.mark.parametrize("length,expected", [(7, 422), (8, 201), (128, 201), (129, 422)])
def test_first_manager_password_boundaries(client, length, expected):
    password = "a" * length
    response = setup(client, password=password)
    assert response.status_code == expected, response.text
    if expected == 201:
        assert login(client, "首位店长", password).status_code == 200
    else:
        assert db_rows(client, "SELECT id FROM users") == []


@pytest.mark.parametrize("length,expected", [(7, 422), (8, 201), (128, 201), (129, 422)])
def test_employee_registration_password_boundaries(client, manager, length, expected):
    bootstrap(client)
    password = "a" * length
    response = client.post(PREFIX + "/auth/register", json={
        "name": "注册员工", "password": password, "passwordConfirm": password,
    })
    assert response.status_code == expected, response.text
    if expected == 201:
        result = login(client, "注册员工", password)
        assert result.status_code == 200
        assert result.json()["user"]["status"] == "pending"
    else:
        assert db_rows(client, "SELECT id FROM users WHERE name='注册员工'") == []


@pytest.mark.parametrize("role", ["employee", "manager"])
def test_manager_created_accounts_reject_seven_and_accept_eight(client, manager, role):
    payload = {"name": "直接建号", "role": role, "initialPassword": "1234567"}
    rejected = client.post(PREFIX + "/users", json=payload)
    assert rejected.status_code == 422, rejected.text
    assert db_rows(client, "SELECT id FROM users WHERE name='直接建号'") == []
    created = client.post(PREFIX + "/users", json={**payload, "initialPassword": "12345678"})
    assert created.status_code == 201, created.text
    assert created.json()["user"]["role"] == role
    assert login(client, "直接建号", "12345678").status_code == 200


@pytest.mark.parametrize("role", ["employee", "manager"])
def test_both_roles_can_change_to_eight_character_password(client, manager, role):
    from m1_helpers import create_user

    create_user(client, name="修改密码", role=role)
    assert login(client, "修改密码").status_code == 200
    for password, expected in [("1234567", 422), ("12345678", 200)]:
        response = client.post(PREFIX + "/auth/password", json={
            "oldPassword": PASSWORD, "newPassword": password, "newPasswordConfirm": password,
        })
        assert response.status_code == expected, response.text
    assert login(client, "修改密码", "12345678").status_code == 200


@pytest.mark.parametrize("role", ["employee", "manager"])
def test_generated_and_reset_passwords_remain_at_least_eight(client, manager, role):
    created = client.post(PREFIX + "/users", json={"name": "随机密码", "role": role})
    assert created.status_code == 201, created.text
    assert 8 <= len(created.json()["temporaryPassword"]) <= 128
    reset = client.post(PREFIX + "/users/" + created.json()["user"]["id"] + "/reset-password")
    assert reset.status_code == 200, reset.text
    password = reset.json()["temporaryPassword"]
    assert 8 <= len(password) <= 128
    assert login(client, "随机密码", password).status_code == 200
