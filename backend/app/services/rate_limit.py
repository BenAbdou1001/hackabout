"""Compteur d'essais en base, donc partage entre tous les processus de l'API."""

import hashlib
from datetime import UTC, datetime, timedelta

from sqlalchemy import case, delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import TooManyRequests
from app.models import RateLimit

WINDOW = timedelta(minutes=15)


async def hit(session: AsyncSession, action: str, who: str, limit: int) -> None:
    """Compte un essai et refuse au-dela de `limit` par quart d'heure."""
    # Empreinte : on ne garde ni adresse IP ni email en clair.
    key = f"{action}:{hashlib.sha256(who.encode()).hexdigest()}"
    now = datetime.now(UTC)
    expired = RateLimit.window_start < now - WINDOW
    count = await session.scalar(
        insert(RateLimit)
        .values(key=key, window_start=now, count=1)
        .on_conflict_do_update(
            index_elements=[RateLimit.key],
            set_={
                "count": case((expired, 1), else_=RateLimit.count + 1),
                "window_start": case((expired, now), else_=RateLimit.window_start),
            },
        )
        .returning(RateLimit.count)
    )
    await session.commit()  # l'essai compte meme si la suite echoue
    if count is not None and count > limit:
        raise TooManyRequests()


async def purge(session: AsyncSession) -> None:
    await session.execute(
        delete(RateLimit).where(RateLimit.window_start < datetime.now(UTC) - WINDOW)
    )
