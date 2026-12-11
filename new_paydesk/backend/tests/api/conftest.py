import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from m1_helpers import setup


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(Settings(db_path=tmp_path / "nested" / "test.sqlite3"))) as test_client:
        yield test_client


@pytest.fixture
def manager(client):
    response = setup(client)
    assert response.status_code == 201, response.text
    return response.json()
