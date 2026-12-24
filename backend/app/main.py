from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.api.auth import router as auth_router
from app.api.community import public_router as organizers_router
from app.api.community import router as me_router
from app.api.events import router as events_router
from app.api.google import router as google_router
from app.api.health import router as health_router
from app.api.reference import router as reference_router
from app.config import settings
from app.database import engine
from app.exceptions import AppError
from app.logger import logger


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield
    await engine.dispose()


app = FastAPI(title="HackGlobe API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


@app.middleware("http")
async def refuse_foreign_origins(request: Request, call_next):
    """Un autre site ne doit pas pouvoir agir avec les cookies d'un utilisateur connecte."""
    origin = request.headers.get("origin")
    if request.method in UNSAFE_METHODS and origin is not None:
        own = f"{request.url.scheme}://{request.url.netloc}"
        if origin not in (own, *settings.allowed_origins_list):
            return _error(403, "Origin not allowed")
    return await call_next(request)


def _error(code: int, message: object, extra: dict | None = None) -> JSONResponse:
    return JSONResponse(
        status_code=code,
        content={"error": {"message": message, "code": code, "extra_details": extra}},
    )


@app.exception_handler(AppError)
async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
    return _error(exc.code, exc.message, exc.extra_details)


@app.exception_handler(HTTPException)
async def handle_http_error(_: Request, exc: HTTPException) -> JSONResponse:
    return _error(exc.status_code, exc.detail)


@app.exception_handler(Exception)
async def handle_unexpected(_: Request, exc: Exception) -> JSONResponse:
    logger.error("Erreur non geree", exc_info=exc)
    return _error(500, "Erreur interne")


app.include_router(health_router)
app.include_router(auth_router)
app.include_router(google_router)
app.include_router(events_router)
app.include_router(reference_router)
app.include_router(organizers_router)
app.include_router(me_router)
