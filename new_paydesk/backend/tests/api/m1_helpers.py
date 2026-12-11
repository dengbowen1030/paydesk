"""Real HTTP and database helpers shared by M1 acceptance tests."""
from contextlib import closing

from app.core.db import connect_db

PASSWORD = "ExamplePass123"
PREFIX = "/api/v1"


def bootstrap(client):
    response = client.get(PREFIX + "/setup/status")
    assert response.status_code == 200, response.text
    client.headers["X-CSRF-Token"] = response.headers["X-CSRF-Token"]
    return response


def setup(client, name="首位店长", password=PASSWORD, **extra):
    bootstrap(client)
    response = client.post(PREFIX + "/setup/manager", json={
        "name": name, "password": password, "passwordConfirm": password, **extra,
    })
    if response.status_code == 201:
        client.headers["X-CSRF-Token"] = response.json()["csrfToken"]
    return response


def login(client, name, password=PASSWORD):
    bootstrap(client)
    response = client.post(PREFIX + "/auth/login", json={"name": name, "password": password})
    if response.status_code == 200:
        client.headers["X-CSRF-Token"] = response.json()["csrfToken"]
    return response


def create_user(client, name="测试员工", role="employee", password=PASSWORD):
    response = client.post(PREFIX + "/users", json={"name": name, "role": role, "initialPassword": password})
    assert response.status_code == 201, response.text
    return response.json()["user"]


def db_rows(client, sql, params=()):
    with closing(connect_db(client.app.state.settings.db_path)) as connection:
        return [dict(row) for row in connection.execute(sql, params)]
