"""Manager-only audit records with opaque cursor pagination."""
from typing import Any

from pydantic import AwareDatetime, Field

from .common import ContractModel, Identifier


class AuditLog(ContractModel):
    id: int = Field(strict=True, ge=1, description="审计记录递增标识。", examples=[1])
    actor_id: Identifier | None = Field(description="操作人；系统事件可为 null。", examples=["user-1", None])
    action: str = Field(description="稳定操作标识。", examples=["user.disable"])
    target_type: str = Field(description="目标类型。", examples=["user"])
    target_id: str = Field(description="被操作对象标识。", examples=["user-2"])
    reason: str | None = Field(description="操作原因，未提供时为 null。", examples=["员工离职", None])
    before: dict[str, Any] | None = Field(description="变更前公开业务快照，不含密码、会话或其他秘密。", examples=[{"status": "approved", "version": 1}])
    after: dict[str, Any] | None = Field(description="变更后公开业务快照，不含密码、会话或其他秘密。", examples=[{"status": "disabled", "version": 2}])
    ip: str | None = Field(description="真实客户端 IP；仅直连地址为 127.0.0.1 时采信 X-Real-IP。", examples=["192.0.2.10"])
    created_at: AwareDatetime = Field(description="事件时间，含时区偏移 ISO8601。", examples=["2026-11-30T08:00:00+08:00"])


class AuditLogsResponse(ContractModel):
    items: list[AuditLog] = Field(description="按 createdAt DESC、id DESC 排序，最多 limit 条。", examples=[[]])
    next_cursor: str | None = Field(description="下一页不透明游标；无后续记录时为 null。与当前筛选条件配套使用。", examples=["opaque-next-page-cursor", None])
