"""Application errors raised by the service layer and turned into HTTP responses.

Response body: {"detail": <French message>, "code": <stable code>, "params": {...}}.
The frontend translates `code` + `params` into the user's language; `detail` is a fallback.
"""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class AppError(Exception):
    status_code = 400
    code = "bad_request"

    def __init__(self, detail: str, code: str | None = None, params: dict[str, Any] | None = None):
        super().__init__(detail)
        self.detail = detail
        self.params = params or {}
        if code:
            self.code = code


class BadRequestError(AppError):
    status_code = 400
    code = "bad_request"


class UnauthorizedError(AppError):
    status_code = 401
    code = "unauthorized"


class ForbiddenError(AppError):
    status_code = 403
    code = "forbidden"


class NotFoundError(AppError):
    status_code = 404
    code = "not_found"


class ConflictError(AppError):
    status_code = 409
    code = "conflict"


class UnprocessableError(AppError):
    status_code = 422
    code = "unprocessable"


class TooManyRequestsError(AppError):
    """Rate limit hit. params["retry_after_seconds"] also becomes the Retry-After header."""

    status_code = 429
    code = "too_many_attempts"


class ExternalServiceError(AppError):
    status_code = 503
    code = "external_service_unavailable"


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        headers: dict[str, str] = {}
        if exc.status_code == 401:
            headers["WWW-Authenticate"] = "Bearer"
        if "retry_after_seconds" in exc.params:
            headers["Retry-After"] = str(exc.params["retry_after_seconds"])
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail, "code": exc.code, "params": exc.params},
            headers=headers or None,
        )
