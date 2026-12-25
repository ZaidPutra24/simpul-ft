import logging
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)

_HTTP_MESSAGES = {
    status.HTTP_400_BAD_REQUEST: "Permintaan tidak valid.",
    status.HTTP_401_UNAUTHORIZED: "Autentikasi diperlukan.",
    status.HTTP_403_FORBIDDEN: "Akses ditolak.",
    status.HTTP_404_NOT_FOUND: "Data tidak ditemukan.",
    status.HTTP_409_CONFLICT: "Permintaan bertentangan dengan data saat ini.",
    status.HTTP_422_UNPROCESSABLE_CONTENT: "Permintaan tidak valid.",
    status.HTTP_429_TOO_MANY_REQUESTS: "Terlalu banyak permintaan.",
    status.HTTP_500_INTERNAL_SERVER_ERROR: "Terjadi kesalahan internal.",
    status.HTTP_503_SERVICE_UNAVAILABLE: "Layanan sementara tidak tersedia.",
}
HTTP_ERROR_MESSAGES = _HTTP_MESSAGES


def _request_id(request: Request) -> str:
    request_id = getattr(request.state, "request_id", None)
    if request_id is None:
        request_id = str(uuid4())
        request.state.request_id = request_id
    return request_id


def _error_response(
    request: Request,
    *,
    code: str,
    message: str,
    status_code: int,
    details: list[dict[str, str]] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    request_id = _request_id(request)
    content: dict[str, Any] = {
        "error": {
            "code": code,
            "message": message,
            "request_id": request_id,
        }
    }
    if details:
        content["error"]["details"] = details
    response_headers = dict(headers or {})
    response_headers["X-Request-ID"] = request_id
    return JSONResponse(
        status_code=status_code,
        content=content,
        headers=response_headers,
    )


def install_error_handlers(app: FastAPI) -> None:
    @app.middleware("http")
    async def attach_request_id(request: Request, call_next: Any) -> Any:
        from time import perf_counter

        started = perf_counter()
        request.state.request_id = str(uuid4())
        response = await call_next(request)
        response.headers["X-Request-ID"] = request.state.request_id
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Cache-Control", "no-store")
        response.headers.setdefault("Pragma", "no-cache")
        response.headers.setdefault(
            "Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
        )
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault(
            "Permissions-Policy", "geolocation=(), microphone=(), camera=()"
        )
        logger.info(
            "http.request_complete",
            extra={
                "request_id": request.state.request_id,
                "method": request.method,
                "status_code": response.status_code,
                "duration_ms": round((perf_counter() - started) * 1000, 2),
            },
        )
        return response

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        message = _HTTP_MESSAGES.get(exc.status_code, "Permintaan gagal diproses.")
        return _error_response(
            request,
            code=f"http_{exc.status_code}",
            message=message,
            status_code=exc.status_code,
            headers=exc.headers,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        details = [
            {
                "field": ".".join(str(part) for part in error["loc"] if part != "body"),
                "message": "Nilai tidak valid.",
            }
            for error in exc.errors()
        ]
        return _error_response(
            request,
            code="validation_error",
            message="Permintaan tidak valid.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            details=details,
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        request_id = _request_id(request)
        logger.error(
            "http.unhandled_error",
            extra={"request_id": request_id, "exception_type": type(exc).__name__},
        )
        return _error_response(
            request,
            code="internal_error",
            message="Terjadi kesalahan internal.",
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
