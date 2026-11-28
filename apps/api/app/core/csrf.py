from starlette.responses import JSONResponse

from app.core.config import settings
from app.core.request_context import get_request_id

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


class CsrfOriginMiddleware:
    """
    Rejects unsafe browser requests from untrusted origins.

    This is an origin-validation layer for cookie-authenticated
    requests. It does not replace authentication or authorization.
    """

    def __init__(self, app):
        self.app = app

        self.allowed_origins = frozenset(
            settings.cors_origin_list
        )

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        method = scope["method"].upper()

        if method in SAFE_METHODS:
            await self.app(scope, receive, send)
            return

        origins = [
            value.decode("latin-1").strip()
            for key, value in scope.get("headers", [])
            if key.lower() == b"origin"
        ]

        if (
            len(origins) != 1
            or origins[0].rstrip("/") not in self.allowed_origins
        ):
            response = JSONResponse(
                status_code=403,
                content={
                    "error": {
                        "code": "csrf_origin_rejected",
                        "message": "Request origin is not allowed.",
                        "request_id": get_request_id(),
                    }
                },
            )

            await response(scope, receive, send)
            return

        await self.app(scope, receive, send)
