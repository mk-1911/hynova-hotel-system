import logging

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.request_context import get_request_id

logger = logging.getLogger(__name__)


SAFE_HTTP_MESSAGES = {
    400: "The request could not be processed.",
    401: "Authentication is required.",
    403: "You do not have permission to perform this action.",
    404: "The requested resource was not found.",
    405: "This method is not allowed.",
    409: "The request conflicts with the current resource state.",
    413: "The request is too large.",
    415: "The request format is not supported.",
    422: "The request contains invalid data.",
    429: "Too many requests. Please try again later.",
    503: "The service is temporarily unavailable.",
}


def error_response(
    *,
    status_code: int,
    code: str,
    message: str,
    headers: dict | None = None,
    fields: list | None = None,
) -> JSONResponse:
    error = {
        "code": code,
        "message": message,
        "request_id": get_request_id(),
    }

    if fields is not None:
        error["fields"] = fields

    return JSONResponse(
        status_code=status_code,
        content={"error": error},
        headers=headers,
    )


async def http_exception_handler(
    request: Request,
    exc: StarletteHTTPException,
):
    preserve_detail_statuses = {400, 404, 409, 422, 429}
    if (
        exc.status_code in preserve_detail_statuses
        and isinstance(exc.detail, str)
        and exc.detail.strip()
    ):
        message = exc.detail.strip()
    else:
        message = SAFE_HTTP_MESSAGES.get(
            exc.status_code,
            "The request could not be completed.",
        )

    return error_response(
        status_code=exc.status_code,
        code="http_error",
        message=message,
        headers=exc.headers,
    )


async def validation_exception_handler(
    request: Request,
    exc: RequestValidationError,
):
    errors = []

    for error in exc.errors():
        location = ".".join(
            str(part)
            for part in error.get("loc", [])
        )

        errors.append({
            "field": location,
            "code": error.get("type", "invalid"),
        })

    return error_response(
        status_code=422,
        code="validation_error",
        message="One or more fields contain invalid data.",
        fields=errors,
    )


async def unhandled_exception_handler(
    request: Request,
    exc: Exception,
):
    logger.exception(
        "Unhandled application exception"
    )

    return error_response(
        status_code=500,
        code="internal_server_error",
        message="An unexpected error occurred.",
    )
