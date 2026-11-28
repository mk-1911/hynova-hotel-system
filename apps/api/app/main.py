import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1.auth import router as auth_router
from app.api.v1.business_modules import router as business_modules_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.health import router as health_router
from app.api.v1.hotel_operations import router as hotel_operations_router
from app.api.v1.registration import router as registration_router
from app.api.v1.reservations import router as reservations_router
from app.core.config import settings
from app.core.csrf import CsrfOriginMiddleware
from app.core.exceptions import (
    http_exception_handler,
    unhandled_exception_handler,
    validation_exception_handler,
)
from app.core.logging_config import configure_logging
from app.core.middleware import SecurityHeadersMiddleware
from app.db.session import engine

configure_logging()

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Application startup")

    try:
        yield
    finally:
        logger.info("Application shutdown")

        # Close pooled connections cleanly when the process stops.
        engine.dispose()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    debug=settings.DEBUG,
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url=None,
    openapi_url="/openapi.json" if settings.DEBUG else None,
    lifespan=lifespan,
)



app.add_middleware(CsrfOriginMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=[
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS",
    ],
    allow_headers=[
        "Content-Type",
        "Authorization",
        "X-Request-ID",
        "X-CSRF-Token",
    ],
    expose_headers=[
        "X-Request-ID",
    ],
    max_age=600,
)

app.add_middleware(
    SecurityHeadersMiddleware,
    enable_hsts=settings.ENABLE_HSTS,
)


# Exception handlers
app.add_exception_handler(
    StarletteHTTPException,
    http_exception_handler,
)

app.add_exception_handler(
    RequestValidationError,
    validation_exception_handler,
)

app.add_exception_handler(
    Exception,
    unhandled_exception_handler,
)


# API routers

app.include_router(
    business_modules_router,
    prefix=settings.API_V1_PREFIX,
)


app.include_router(
    dashboard_router,
    prefix=settings.API_V1_PREFIX,
)

app.include_router(
    reservations_router,
    prefix=settings.API_V1_PREFIX,
)

app.include_router(
    health_router,
    prefix=settings.API_V1_PREFIX,
)

app.include_router(
    registration_router,
    prefix=settings.API_V1_PREFIX,
)

app.include_router(
    auth_router,
    prefix=settings.API_V1_PREFIX,
)

app.include_router(
    hotel_operations_router,
    prefix=settings.API_V1_PREFIX,
)


@app.get("/", tags=["Root"])
async def root():
    return {
        "message": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "running",
        "docs": "/docs" if settings.DEBUG else None,
    }
