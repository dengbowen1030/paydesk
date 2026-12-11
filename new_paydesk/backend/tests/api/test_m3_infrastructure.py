"""M3 shared storage and stable public error contracts."""
import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.core.errors import ERROR_STATUS
from app.main import create_app


def test_proof_directory_follows_database_parent_instead_of_data_directory(tmp_path):
    settings = Settings(data_dir=tmp_path / "default", db_path=tmp_path / "custom" / "store.sqlite3")
    assert settings.proof_dir == tmp_path / "custom" / "proof-files"
    assert not settings.proof_dir.exists()
    with pytest.raises((AttributeError, ValidationError)):
        settings.proof_dir = tmp_path / "elsewhere"
    assert Settings(data_dir=tmp_path / "default").proof_dir == tmp_path / "default" / "proof-files"


def test_m3_error_codes_are_exported_with_stable_statuses():
    expected = {
        "SHOP_WINDOW_FORBIDDEN": 403, "ARTIFACT_EDIT_EXPIRED": 403,
        "WORK_ENTRY_OUT_OF_WINDOW": 409, "PROOF_CONFLICT": 409,
        "BUSINESS_CONFLICT": 409, "CHAT_READ_ONLY": 409, "INVALID_IMAGE": 422,
    }
    schema = create_app().openapi()
    assert expected.items() <= ERROR_STATUS.items()
    assert expected.items() <= schema["x-error-codes"].items()
    assert expected.keys() <= set(schema["components"]["schemas"]["ErrorCode"]["enum"])
    assert schema["info"]["title"] == "PayDesk M5 API"
    assert schema["info"]["version"] == "5.0.0"
