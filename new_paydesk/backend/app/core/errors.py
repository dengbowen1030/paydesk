"""Central application errors and their public OpenAPI envelope."""
from enum import StrEnum
from typing import Any

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, JsonValue
from starlette.exceptions import HTTPException


class ErrorCode(StrEnum):
    WEEK_ALREADY_PUBLISHED = "WEEK_ALREADY_PUBLISHED"
    WEEK_GRAB_NOT_FINISHED = "WEEK_GRAB_NOT_FINISHED"
    AUTH_REQUIRED = "AUTH_REQUIRED"
    INVALID_CREDENTIALS = "INVALID_CREDENTIALS"
    CSRF_INVALID = "CSRF_INVALID"
    FORBIDDEN = "FORBIDDEN"
    ACCOUNT_NOT_APPROVED = "ACCOUNT_NOT_APPROVED"
    SETUP_TOKEN_INVALID = "SETUP_TOKEN_INVALID"
    NOT_FOUND = "NOT_FOUND"
    METHOD_NOT_ALLOWED = "METHOD_NOT_ALLOWED"
    USERNAME_TAKEN = "USERNAME_TAKEN"
    VERSION_CONFLICT = "VERSION_CONFLICT"
    SCHEDULE_CONFLICT = "SCHEDULE_CONFLICT"
    SCHEDULE_LOCKED = "SCHEDULE_LOCKED"
    GRAB_PLAN_OVERLAP = "GRAB_PLAN_OVERLAP"
    GRAB_PLAN_LOCKED = "GRAB_PLAN_LOCKED"
    GRAB_NOT_OPEN = "GRAB_NOT_OPEN"
    GRAB_QUOTA_EXCEEDED = "GRAB_QUOTA_EXCEEDED"
    GRAB_CAPACITY_FULL = "GRAB_CAPACITY_FULL"
    SHIFT_CHANGE_CONFLICT = "SHIFT_CHANGE_CONFLICT"
    SHIFT_CHANGE_NOT_ELIGIBLE = "SHIFT_CHANGE_NOT_ELIGIBLE"
    SHOP_WINDOW_FORBIDDEN = "SHOP_WINDOW_FORBIDDEN"
    ARTIFACT_EDIT_EXPIRED = "ARTIFACT_EDIT_EXPIRED"
    WORK_ENTRY_OUT_OF_WINDOW = "WORK_ENTRY_OUT_OF_WINDOW"
    PROOF_CONFLICT = "PROOF_CONFLICT"
    BUSINESS_CONFLICT = "BUSINESS_CONFLICT"
    CHAT_READ_ONLY = "CHAT_READ_ONLY"
    INVALID_IMAGE = "INVALID_IMAGE"
    REVIEW_CONFLICT = "REVIEW_CONFLICT"
    REVIEW_PROOF_STALE = "REVIEW_PROOF_STALE"
    REVIEW_INCOMPLETE = "REVIEW_INCOMPLETE"
    FORMULA_INVALID = "FORMULA_INVALID"
    FORMULA_CONFLICT = "FORMULA_CONFLICT"
    FORMULA_DEFAULT_PROTECTED = "FORMULA_DEFAULT_PROTECTED"
    PAYROLL_NOT_READY = "PAYROLL_NOT_READY"
    PAYROLL_CONFLICT = "PAYROLL_CONFLICT"
    ADJUSTMENT_LOCKED = "ADJUSTMENT_LOCKED"
    WAGE_NOT_READY = "WAGE_NOT_READY"
    WAGE_CONFLICT = "WAGE_CONFLICT"
    WAGE_STATEMENT_STALE = "WAGE_STATEMENT_STALE"
    WAGE_NO_DIFFERENCE = "WAGE_NO_DIFFERENCE"
    WAGE_ALREADY_PUBLISHED = "WAGE_ALREADY_PUBLISHED"
    WAGE_PAYMENT_INVALID = "WAGE_PAYMENT_INVALID"
    WAGE_PAYMENT_EXCEEDED = "WAGE_PAYMENT_EXCEEDED"
    FINANCE_CONFLICT = "FINANCE_CONFLICT"
    LEGACY_LOCKED = "LEGACY_LOCKED"
    IMPORT_INVALID = "IMPORT_INVALID"
    IMPORT_CONFLICT = "IMPORT_CONFLICT"
    BACKUP_BUSY = "BACKUP_BUSY"
    BACKUP_INVALID = "BACKUP_INVALID"
    SERVICE_MAINTENANCE = "SERVICE_MAINTENANCE"
    LAST_MANAGER_PROTECTED = "LAST_MANAGER_PROTECTED"
    LAST_ACTIVE_SHOP = "LAST_ACTIVE_SHOP"
    SETUP_ALREADY_DONE = "SETUP_ALREADY_DONE"
    VALIDATION_ERROR = "VALIDATION_ERROR"
    RATE_LIMITED = "RATE_LIMITED"
    INTERNAL_ERROR = "INTERNAL_ERROR"
    NOT_IMPLEMENTED = "NOT_IMPLEMENTED"


ERROR_STATUS = {
    ErrorCode.WEEK_ALREADY_PUBLISHED: 409, ErrorCode.WEEK_GRAB_NOT_FINISHED: 409,
    ErrorCode.AUTH_REQUIRED: 401, ErrorCode.INVALID_CREDENTIALS: 401,
    ErrorCode.CSRF_INVALID: 403, ErrorCode.FORBIDDEN: 403,
    ErrorCode.ACCOUNT_NOT_APPROVED: 403, ErrorCode.SETUP_TOKEN_INVALID: 403,
    ErrorCode.NOT_FOUND: 404, ErrorCode.METHOD_NOT_ALLOWED: 405,
    ErrorCode.USERNAME_TAKEN: 409, ErrorCode.VERSION_CONFLICT: 409,
    ErrorCode.SCHEDULE_CONFLICT: 409, ErrorCode.SCHEDULE_LOCKED: 409,
    ErrorCode.GRAB_PLAN_OVERLAP: 409, ErrorCode.GRAB_PLAN_LOCKED: 409,
    ErrorCode.GRAB_NOT_OPEN: 409, ErrorCode.GRAB_QUOTA_EXCEEDED: 409,
    ErrorCode.GRAB_CAPACITY_FULL: 409, ErrorCode.SHIFT_CHANGE_CONFLICT: 409,
    ErrorCode.SHIFT_CHANGE_NOT_ELIGIBLE: 409,
    ErrorCode.SHOP_WINDOW_FORBIDDEN: 403, ErrorCode.ARTIFACT_EDIT_EXPIRED: 403,
    ErrorCode.WORK_ENTRY_OUT_OF_WINDOW: 409, ErrorCode.PROOF_CONFLICT: 409,
    ErrorCode.BUSINESS_CONFLICT: 409, ErrorCode.CHAT_READ_ONLY: 409,
    ErrorCode.INVALID_IMAGE: 422,
    ErrorCode.REVIEW_CONFLICT: 409, ErrorCode.REVIEW_PROOF_STALE: 409,
    ErrorCode.REVIEW_INCOMPLETE: 409, ErrorCode.FORMULA_INVALID: 422,
    ErrorCode.FORMULA_CONFLICT: 409, ErrorCode.FORMULA_DEFAULT_PROTECTED: 409,
    ErrorCode.PAYROLL_NOT_READY: 409, ErrorCode.PAYROLL_CONFLICT: 409,
    ErrorCode.ADJUSTMENT_LOCKED: 409, ErrorCode.WAGE_NOT_READY: 409,
    ErrorCode.WAGE_CONFLICT: 409, ErrorCode.WAGE_STATEMENT_STALE: 409,
    ErrorCode.WAGE_NO_DIFFERENCE: 409, ErrorCode.WAGE_ALREADY_PUBLISHED: 409,
    ErrorCode.WAGE_PAYMENT_INVALID: 409, ErrorCode.WAGE_PAYMENT_EXCEEDED: 409,
    ErrorCode.FINANCE_CONFLICT: 409, ErrorCode.LEGACY_LOCKED: 409,
    ErrorCode.IMPORT_INVALID: 422, ErrorCode.IMPORT_CONFLICT: 409,
    ErrorCode.BACKUP_BUSY: 409, ErrorCode.BACKUP_INVALID: 422,
    ErrorCode.SERVICE_MAINTENANCE: 503,
    ErrorCode.LAST_MANAGER_PROTECTED: 409, ErrorCode.LAST_ACTIVE_SHOP: 409,
    ErrorCode.SETUP_ALREADY_DONE: 409, ErrorCode.VALIDATION_ERROR: 422,
    ErrorCode.RATE_LIMITED: 429, ErrorCode.INTERNAL_ERROR: 500,
    ErrorCode.NOT_IMPLEMENTED: 501,
}


class ErrorBody(BaseModel):
    code: ErrorCode = Field(description="稳定的应用错误码", examples=["VERSION_CONFLICT"])
    message: str = Field(description="可展示给用户的错误说明", examples=["数据已更新，请刷新后重试"])
    details: JsonValue = Field(default=None, description="结构化错误信息；绝不回显密码或请求正文", examples=[None])


class ErrorResponse(BaseModel):
    error: ErrorBody = Field(
        description="所有应用及请求校验失败统一使用此结构",
        examples=[{"code": "VERSION_CONFLICT", "message": "数据已更新，请刷新后重试", "details": None}],
    )


class AppError(Exception):
    def __init__(self, code: ErrorCode | str, http_status: int, message: str, details: Any = None):
        super().__init__(message)
        self.code = ErrorCode(code)
        self.http_status = http_status
        self.message = message
        self.details = details


async def app_error_handler(request: Request, error: AppError) -> JSONResponse:
    headers = {"Cache-Control": "no-store"}
    if error.code == ErrorCode.RATE_LIMITED:
        seconds = error.details.get("retryAfter", 300) if isinstance(error.details, dict) else 300
        headers["Retry-After"] = str(max(1, int(seconds)))
    return JSONResponse(status_code=error.http_status, headers=headers, content={
        "error": {"code": error.code.value, "message": error.message, "details": error.details},
    })


async def validation_error_handler(request: Request, error: RequestValidationError) -> JSONResponse:
    # Pydantic errors include raw input and exception context; neither may escape.
    details = [{"location": list(item["loc"]), "type": item["type"]} for item in error.errors()]
    return await app_error_handler(request, AppError("VALIDATION_ERROR", 422, "请求参数无效", details))


async def http_error_handler(request: Request, error: HTTPException) -> JSONResponse:
    codes = {401: "AUTH_REQUIRED", 403: "FORBIDDEN", 404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}
    code = codes.get(error.status_code, "INTERNAL_ERROR")
    status = error.status_code if error.status_code in codes else 500
    response = await app_error_handler(request, AppError(code, status, "请求无法处理"))
    if error.headers and "Allow" in error.headers:
        response.headers["Allow"] = error.headers["Allow"]
    return response


async def internal_error_handler(request: Request, error: Exception) -> JSONResponse:
    return await app_error_handler(request, AppError("INTERNAL_ERROR", 500, "服务暂时异常，请重试"))


ERROR_RESPONSES = {
    status: {
        "model": ErrorResponse,
        "description": " / ".join(code.value for code, value in ERROR_STATUS.items() if value == status),
        "content": {"application/json": {"examples": {
            code.value: {"value": {"error": {
                "code": code.value,
                "message": "姓名或密码错误" if code == ErrorCode.INVALID_CREDENTIALS else "请求无法完成",
                "details": {"retryAfter": 300} if code == ErrorCode.RATE_LIMITED else None,
            }}} for code, value in ERROR_STATUS.items() if value == status
        }}},
        **({"headers": {"Retry-After": {"description": "再次尝试前等待的秒数", "schema": {"type": "integer", "minimum": 1}}}} if status == 429 else {}),
    } for status in sorted(set(ERROR_STATUS.values()))
}
