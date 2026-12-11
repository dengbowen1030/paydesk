"""Drain existing API requests before switching an immutable data generation."""
from contextlib import contextmanager
import threading
import time

from fastapi import Request

from app.core.errors import AppError, app_error_handler


class MaintenanceGate:
    def __init__(self):
        self.condition = threading.Condition()
        self.active = set()
        self.maintaining = False

    def enter(self, token):
        with self.condition:
            if self.maintaining:
                raise AppError("SERVICE_MAINTENANCE", 503, "正在安全恢复数据，请稍后重新登录")
            self.active.add(token)

    def leave(self, token):
        with self.condition:
            self.active.discard(token)
            self.condition.notify_all()

    @contextmanager
    def exclusive(self, owner, timeout=15):
        with self.condition:
            if self.maintaining:
                raise AppError("BACKUP_BUSY", 409, "已有恢复正在进行")
            self.maintaining = True
            deadline = time.monotonic() + timeout
            while self.active - {owner}:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    self.maintaining = False
                    self.condition.notify_all()
                    raise AppError("BACKUP_BUSY", 409, "仍有操作或下载进行中，请完成后再恢复")
                self.condition.wait(remaining)
        try:
            yield
        finally:
            with self.condition:
                self.maintaining = False
                self.condition.notify_all()


class MaintenanceMiddleware:
    """Outer middleware tracks complete responses, including download streams."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith("/api/v1/"):
            await self.app(scope, receive, send)
            return
        application = scope["app"]
        gate = application.state.maintenance_gate
        token = object()
        try:
            gate.enter(token)
        except AppError as error:
            response = await app_error_handler(Request(scope), error)
            await response(scope, receive, send)
            return
        scope.setdefault("state", {})["paydesk_request_token"] = token
        scope["state"]["paydesk_db_path"] = application.state.settings.db_path
        try:
            await self.app(scope, receive, send)
        finally:
            gate.leave(token)
