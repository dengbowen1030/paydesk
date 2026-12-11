"""Exercise the shared M2 header/role dependencies with real M1 sessions."""
from typing import Annotated

from fastapi import Depends
import pytest

from m1_helpers import create_user, login


def install_probe(client, role):
    from app.api.v1 import dependencies

    assert hasattr(dependencies, "request_id_contract"), "M2 header dependency is missing"
    assert hasattr(dependencies, role + "_contract"), "M2 role dependency is missing"

    @client.app.post("/api/v1/m2-header-probe", dependencies=[
        Depends(dependencies.session_contract), Depends(getattr(dependencies, role + "_contract")),
        Depends(dependencies.csrf_contract),
    ], include_in_schema=False)
    def probe(request_id: Annotated[str, Depends(dependencies.request_id_contract)]):
        return {"received": request_id}


@pytest.mark.parametrize("request_id", ["r" * 16, "r" * 128, "req-a123456789012", "123e4567-e89b-12d3-a456-426614174000"])
def test_request_id_header_preserves_valid_logical_intent(client, manager, request_id):
    install_probe(client, "manager")
    response = client.post("/api/v1/m2-header-probe", headers={"X-Request-Id": request_id})
    assert response.status_code == 200
    assert response.json() == {"received": request_id}


@pytest.mark.parametrize("request_id", [None, "", "r" * 15, "r" * 129, "req-with space-12345", "req-with\ttab-12345", "req-with-\x7f-12345"])
def test_request_id_header_rejects_missing_or_invalid_values(client, manager, request_id):
    install_probe(client, "manager")
    headers = {} if request_id is None else {"X-Request-Id": request_id}
    response = client.post("/api/v1/m2-header-probe", headers=headers)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize("actor_role,required_role", [("manager", "employee"), ("employee", "manager")])
def test_role_dependency_forbids_wrong_role_before_header_validation(client, manager, actor_role, required_role):
    if actor_role == "employee":
        create_user(client)
        assert login(client, "测试员工").status_code == 200
    install_probe(client, required_role)
    response = client.post("/api/v1/m2-header-probe")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"
