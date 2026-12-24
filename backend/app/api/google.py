from typing import Annotated

from fastapi import APIRouter, Cookie, Query
from fastapi.responses import RedirectResponse

from app.api.auth import set_auth_cookies
from app.config import settings
from app.deps.deps import SessionDep
from app.exceptions import AppError
from app.services import google as service

router = APIRouter(prefix="/auth/google", tags=["auth"])

FLOW_COOKIE = "google_flow"


@router.get("", response_class=RedirectResponse, status_code=302)
async def start(next: Annotated[str, Query(max_length=500)] = "/") -> RedirectResponse:
    url, flow = service.start(next)
    response = RedirectResponse(url, status_code=302)
    response.set_cookie(
        FLOW_COOKIE,
        flow,
        max_age=int(service.FLOW_LIFETIME.total_seconds()),
        httponly=True,
        secure=settings.ENV == "production",
        samesite="lax",
        path="/",
    )
    return response


@router.get("/callback", response_class=RedirectResponse, status_code=302)
async def callback(
    session: SessionDep,
    state: str = "",
    code: str = "",
    google_flow: Annotated[str | None, Cookie()] = None,
) -> RedirectResponse:
    """L'utilisateur arrive ici depuis Google : une erreur doit le ramener sur le site."""
    site = settings.FRONTEND_URL.rstrip("/")
    try:
        # Sans code, l'utilisateur a annule chez Google.
        tokens, path = (
            await service.finish(session, google_flow, state, code) if code else (None, "")
        )
    except AppError:
        tokens = None
    if tokens is None:
        response = RedirectResponse(f"{site}/login?error=google", status_code=302)
    else:
        response = RedirectResponse(f"{site}{path}", status_code=302)
        set_auth_cookies(response, tokens)
    response.delete_cookie(FLOW_COOKIE, path="/")
    return response
