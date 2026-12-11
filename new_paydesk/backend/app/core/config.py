"""Environment configuration without an additional settings dependency."""
from __future__ import annotations

import os
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, SecretStr, model_validator

BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    env: Literal["dev", "prod"] = "dev"
    data_dir: Path = BACKEND_ROOT / "data"
    db_path: Path | None = None
    setup_token: SecretStr | None = Field(default=None, repr=False)
    backup_internal_token: SecretStr | None = Field(default=None, repr=False)
    offsite_dir: Path | None = None
    wecom_webhook_url: SecretStr | None = Field(default=None, repr=False)
    wecom_daily_summary_time: str = Field(default="22:00", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")

    @model_validator(mode="after")
    def resolve_paths(self) -> Settings:
        object.__setattr__(self, "data_dir", self.data_dir.expanduser().resolve())
        db_path = self.db_path or self.data_dir / "paydesk.sqlite3"
        object.__setattr__(self, "db_path", db_path.expanduser().resolve())
        if self.offsite_dir is not None:
            object.__setattr__(self, "offsite_dir", self.offsite_dir.expanduser().resolve())
        return self

    @property
    def cookie_secure(self) -> bool:
        """Production Secure is mandatory; there is no override setting."""
        return self.env == "prod"

    @property
    def proof_dir(self) -> Path:
        """Keep protected images beside the database for diagnostics and backup."""
        return self.db_path.parent / "proof-files"

    @property
    def origin_dir(self) -> Path:
        """Immutable uploaded JSON bytes belong to the active database generation."""
        return self.db_path.parent / "import-originals"

    @classmethod
    def from_env(cls) -> Settings:
        names = {
            "env": "PAYDESK_ENV",
            "db_path": "PAYDESK_DB_PATH",
            "data_dir": "PAYDESK_DATA_DIR",
            "setup_token": "PAYDESK_SETUP_TOKEN",
            "backup_internal_token": "BACKUP_INTERNAL_TOKEN",
            "offsite_dir": "PAYDESK_OFFSITE_DIR",
            "wecom_webhook_url": "PAYDESK_WECOM_WEBHOOK_URL",
            "wecom_daily_summary_time": "PAYDESK_WECOM_DAILY_SUMMARY_TIME",
        }
        return cls(**{key: os.environ[name] for key, name in names.items() if name in os.environ})
