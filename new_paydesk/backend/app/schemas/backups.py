"""M5 backup jobs, staged restore, capacity and read-only diagnostics contracts."""
from typing import Any, Literal

from pydantic import Field

from .common import ContractModel, Identifier, Version
from .schedules import IsoTimestamp, M2Reason


class OperationAlert(ContractModel):
    code: str
    level: Literal["info", "warning", "critical"]
    message: str


class CapacityStatus(ContractModel):
    total_bytes: int = Field(ge=0)
    used_bytes: int = Field(ge=0)
    free_bytes: int = Field(ge=0)
    used_percent: float = Field(ge=0, le=100)
    level: Literal["normal", "warning", "critical"]


class OffsiteStatus(ContractModel):
    configured: bool
    status: Literal["not_configured", "not_synced", "running", "succeeded", "failed"]
    last_success_at: IsoTimestamp | None
    error: str | None


class BackupJobItem(ContractModel):
    id: Identifier
    kind: Literal["snapshot", "full"]
    trigger: Literal["manual", "scheduled"]
    status: Literal["queued", "running", "succeeded", "failed"]
    created_at: IsoTimestamp
    completed_at: IsoTimestamp | None
    snapshot_at: IsoTimestamp | None
    size_bytes: int = Field(ge=0)
    downloadable: bool
    error: str | None
    offsite_status: Literal["not_configured", "not_synced", "running", "succeeded", "failed"]
    file_count: int = Field(ge=0)


class BackupsResponse(ContractModel):
    jobs: list[BackupJobItem]
    capacity: CapacityStatus
    offsite: OffsiteStatus
    alerts: list[OperationAlert]
    last_success_at: IsoTimestamp | None
    recoverable_at: IsoTimestamp | None
    maintenance: bool
    snapshot_retention_days: Literal[14] = 14
    full_archive_limit: Literal[1] = 1


class CreateBackupRequest(ContractModel):
    kind: Literal["snapshot", "full"] = "full"
    reason: M2Reason


class BackupJobResponse(ContractModel):
    job: BackupJobItem


class DiagnosticFinding(ContractModel):
    code: str
    level: Literal["info", "warning", "error"]
    message: str
    count: int = Field(default=0, ge=0)


class DiagnosticsResponse(ContractModel):
    checked_at: IsoTimestamp
    read_only: Literal[True] = True
    ok: bool
    findings: list[DiagnosticFinding]
    table_counts: dict[str, int]
    file_count: int = Field(ge=0)


class RestorePreviewResponse(ContractModel):
    id: Identifier
    version: Version
    status: Literal["validated", "invalid", "applied"]
    snapshot_at: IsoTimestamp | None
    file_count: int = Field(ge=0)
    size_bytes: int = Field(ge=0)
    table_counts: dict[str, int]
    findings: list[DiagnosticFinding]
    can_apply: bool
    requires_relogin: Literal[True] = True


class ApplyRestoreRequest(ContractModel):
    version: Version
    reason: M2Reason


class ApplyRestoreResponse(ContractModel):
    success: bool
    restored_at: IsoTimestamp
    rollback_available: bool
    requires_relogin: Literal[True] = True

