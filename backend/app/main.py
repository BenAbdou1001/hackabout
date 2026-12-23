from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.api.admin import router as admin_router
from app.api.events import router as events_router
from app.api.health import router as health_router
from app.api.imports import router as imports_router
from app.api.reference import router as reference_router
from app.config import settings
from app.database import engine
from app.exceptions import HTTPBaseException
from app.logger import logger
from app.services.queue import close_queue


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield
    await close_queue()
    await engine.dispose()


app = FastAPI(title="HackGlobe API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _error(code: int, message: object, extra: dict | None = None) -> JSONResponse:
    return JSONResponse(
        status_code=code,
        content={"error": {"message": message, "code": code, "extra_details": extra}},
    )


@app.exception_handler(HTTPBaseException)
async def handle_app_error(_: Request, exc: HTTPBaseException) -> JSONResponse:
    return _error(exc.code, exc.message, exc.extra_details)


@app.exception_handler(HTTPException)
async def handle_http_error(_: Request, exc: HTTPException) -> JSONResponse:
    return _error(exc.status_code, exc.detail)


@app.exception_handler(Exception)
async def handle_unexpected(_: Request, exc: Exception) -> JSONResponse:
    logger.error("Erreur non geree", exc_info=exc)
    return _error(500, "Erreur interne")


app.include_router(health_router)
app.include_router(events_router)
app.include_router(reference_router)
app.include_router(admin_router)
app.include_router(imports_router)
