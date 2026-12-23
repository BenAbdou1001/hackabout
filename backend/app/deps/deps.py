import secrets
from typing import Annotated

from fastapi import Depends, Header
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_session
from app.exceptions import Forbidden

SessionDep = Annotated[AsyncSession, Depends(get_session)]


async def require_admin(x_admin_key: Annotated[str, Header()] = "") -> None:
    """Provisoire, en attendant les comptes utilisateurs. Sans cle configuree, tout est refuse."""
    expected = settings.ADMIN_API_KEY
    if not expected or not secrets.compare_digest(x_admin_key.encode(), expected.encode()):
        raise Forbidden()
