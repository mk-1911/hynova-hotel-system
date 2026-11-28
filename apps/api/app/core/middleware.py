import logging
import time
from uuid import uuid4

from app.core.request_context import (
    reset_request_id,
    set_request_id,
)

logger = logging.getLogger(__name__)


class SecurityHeadersMiddleware:
    """
    Adds request correlation and security headers.

    Also logs request method, path, status code and duration.
    Does not log query strings, request bodies, cookies or tokens.
    """

    def __init__(self, app, enable_hsts: bool = False):
        self.app = app
        self.enable_hsts = enable_hsts

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request_id = str(uuid4())
        token = set_request_id(request_id)

        scope.setdefault("state", {})
        scope["state"]["request_id"] = request_id

        started_at = time.perf_counter()
        status_code = 500

        async def send_with_security_headers(message):
            nonlocal status_code

            if message["type"] == "http.response.start":
                status_code = message["status"]

                headers = list(message.get("headers", []))

                managed_headers = {
                    b"x-request-id",
                    b"x-content-type-options",
                    b"x-frame-options",
                    b"referrer-policy",
                    b"permissions-policy",
                    b"strict-transport-security",
                }

                headers = [
                    (key, value)
                    for key, value in headers
                    if key.lower() not in managed_headers
                ]

                headers.extend([
                    (b"x-request-id", request_id.encode("ascii")),
                    (b"x-content-type-options", b"nosniff"),
                    (b"x-frame-options", b"DENY"),
                    (
                        b"referrer-policy",
                        b"strict-origin-when-cross-origin",
                    ),
                    (
                        b"permissions-policy",
                        b"camera=(), microphone=(), geolocation=()",
                    ),
                ])

                if self.enable_hsts:
                    headers.append((
                        b"strict-transport-security",
                        b"max-age=31536000; includeSubDomains",
                    ))

                message["headers"] = headers

            await send(message)

        try:
            await self.app(
                scope,
                receive,
                send_with_security_headers,
            )

        except Exception:
            logger.exception(
                "Request processing failed: method=%s path=%s",
                scope.get("method"),
                scope.get("path"),
            )
            raise

        finally:
            duration_ms = (
                time.perf_counter() - started_at
            ) * 1000

            log_method = (
                logger.warning
                if status_code >= 500
                else logger.info
            )

            log_method(
                "HTTP request completed: method=%s path=%s "
                "status=%s duration_ms=%.2f",
                scope.get("method"),
                scope.get("path"),
                status_code,
                duration_ms,
            )

            reset_request_id(token)
