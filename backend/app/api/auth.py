from typing import Annotated

from fastapi import APIRouter, Cookie, Response

from app.config import settings
from app.deps.deps import ClientIp, CurrentSession, CurrentUser, SessionDep
from app.dto.auth import (
    AccountDeletion,
    LoginIn,
    PasswordChange,
    ProfilePatch,
    RegisterIn,
    UserOut,
)
from app.services import auth as service
from app.services.auth import Tokens

router = APIRouter(prefix="/auth", tags=["auth"])

RefreshCookie = Annotated[str | None, Cookie()]


def set_auth_cookies(response: Response, tokens: Tokens) -> None:
    cookies = {
        "access_token": (tokens.access, settings.ACCESS_TOKEN_MINUTES * 60),
        "refresh_token": (tokens.refresh, settings.REFRESH_TOKEN_DAYS * 86400),
    }
    for name, (value, max_age) in cookies.items():
        if value is not None:
            response.set_cookie(
                name,
                value,
                max_age=max_age,
                httponly=True,
                secure=settings.ENV == "production",
                samesite="lax",
                path="/",
            )


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")


@router.post("/register", status_code=201)
async def register(
    session: SessionDep, data: RegisterIn, ip: ClientIp, response: Response
) -> UserOut:
    user, tokens = await service.register(session, data, ip)
    set_auth_cookies(response, tokens)
    return UserOut.model_validate(user)


@router.post("/login")
async def login(session: SessionDep, data: LoginIn, ip: ClientIp, response: Response) -> UserOut:
    user, tokens = await service.login(session, data, ip)
    set_auth_cookies(response, tokens)
    return UserOut.model_validate(user)


@router.post("/refresh", status_code=204)
async def refresh(
    session: SessionDep, response: Response, refresh_token: RefreshCookie = None
) -> None:
    set_auth_cookies(response, await service.refresh_session(session, refresh_token))


@router.post("/logout", status_code=204)
async def logout(
    session: SessionDep,
    response: Response,
    access_token: RefreshCookie = None,
    refresh_token: RefreshCookie = None,
) -> None:
    await service.close_session(session, access_token, refresh_token)
    clear_auth_cookies(response)


@router.get("/me")
async def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.patch("/me")
async def update_me(session: SessionDep, user: CurrentUser, data: ProfilePatch) -> UserOut:
    return UserOut.model_validate(await service.update_profile(session, user, data))


@router.post("/password", status_code=204)
async def change_password(
    session: SessionDep, current: CurrentSession, data: PasswordChange
) -> None:
    await service.change_password(session, current, data)


@router.post("/me/delete", status_code=204)
async def delete_me(
    session: SessionDep, user: CurrentUser, data: AccountDeletion, response: Response
) -> None:
    await service.delete_account(session, user, data.password)
    clear_auth_cookies(response)
