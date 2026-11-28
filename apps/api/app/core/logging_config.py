import logging
import sys

from app.core.config import settings
from app.core.request_context import get_request_id


class RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = get_request_id()
        return True


class RequestContextFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        record.request_id = getattr(
            record,
            "request_id",
            get_request_id(),
        )

        return super().format(record)


def configure_logging() -> None:
    handler = logging.StreamHandler(sys.stdout)

    handler.addFilter(RequestIdFilter())

    handler.setFormatter(
        RequestContextFormatter(
            fmt=(
                "%(asctime)s "
                "%(levelname)s "
                "%(name)s "
                "request_id=%(request_id)s "
                "%(message)s"
            ),
            datefmt="%Y-%m-%dT%H:%M:%S",
        )
    )

    root_logger = logging.getLogger()

    # Replace handlers to prevent duplicate log lines.
    root_logger.handlers.clear()
    root_logger.addHandler(handler)
    root_logger.setLevel(settings.LOG_LEVEL)

    # Keep common server logs under the same formatting.
    for logger_name in (
        "uvicorn",
        "uvicorn.error",
        "uvicorn.access",
        "sqlalchemy.engine",
    ):
        server_logger = logging.getLogger(logger_name)
        server_logger.handlers.clear()
        server_logger.propagate = True

    # SQL statement logging can expose sensitive application data.
    logging.getLogger("sqlalchemy.engine").setLevel(
        logging.WARNING
    )
