from typing import Annotated

from fastapi import Cookie, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.models import User, UserSession
from app.services import auth

SessionDep = Annotated[AsyncSession, Depends(get_session)]


async def get_current_session(
    session: SessionDep, access_token: Annotated[str | None, Cookie()] = None
) -> UserSession:
    return await auth.current_session(session, access_token)


CurrentSession = Annotated[UserSession, Depends(get_current_session)]


async def get_current_user(current: CurrentSession) -> User:
    return current.user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_client_ip(request: Request) -> str:
    # Behind a proxy, run uvicorn with --proxy-headers to get the real address.
    return request.client.host if request.client else "unknown"


ClientIp = Annotated[str, Depends(get_client_ip)]
