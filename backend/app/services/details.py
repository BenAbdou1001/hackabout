"""Complete published records from the official site: price, place, who can attend."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.dto.collect import ExtractedEvent
from app.exceptions import BadRequest, ServiceUnavailable
from app.logger import logger
from app.models import Event, EventStatus, Source, SourceKind, Tag
from app.models.event import EventType
from app.services import poster
from app.services.collect.fetcher import Fetcher, FetchError
from app.services.collect.site import is_closed, read_site

# Never the title, dates or country: they come from the source.
FILLABLE = (
    "description", "venue", "registration_deadline", "price_includes", "team_min", "team_max",
    "capacity", "level", "language", "eligibility", "open_to_all", "prizes", "sponsors",
    "organizer_name",
)  # fmt: skip
PRICE = ("is_free", "price", "currency")
# Prices are often announced later: come back.
RETRY_AFTER = timedelta(days=21)
SAME_EDITION = timedelta(days=2)


async def sites_waiting(session: AsyncSession) -> bool:
    """Official sites not read for lack of quota: a missing event matters more than a price."""
    waiting = select(Source.id).where(
        Source.is_active,
        Source.kind == SourceKind.PAGE,
        Source.last_error == poster.QUOTA_REACHED,
    )
    return await session.scalar(waiting.limit(1)) is not None


async def next_events(session: AsyncSession, limit: int) -> list[Event]:
    now = datetime.now(UTC)
    rows = await session.scalars(
        select(Event)
        .where(
            Event.status == EventStatus.PUBLISHED,
            Event.starts_at > now,
            # A record managed by an organizer belongs to them.
            Event.organizer_id.is_(None),
            func.coalesce(Event.registration_url, Event.source_url).is_not(None),
            # Its API already gave everything the page says.
            func.coalesce(Event.source_url, "").not_like("https://unstop.com/%"),
            or_(
                Event.details_checked_at.is_(None),
                and_(Event.is_free.is_(None), Event.details_checked_at < now - RETRY_AFTER),
            ),
        )
        # Hackathons first, then the emptiest records, then the closest ones.
        .order_by(
            Event.type != EventType.HACKATHON, Event.description.is_not(None), Event.starts_at
        )
        .limit(limit)
    )
    return list(rows)


def _missing(event: Event, found: ExtractedEvent) -> dict[str, Any]:
    values = {
        name: getattr(found, name)
        for name in FILLABLE
        if getattr(event, name) is None and getattr(found, name) not in (None, "")
    }
    # Price and currency go together: never half of another source.
    if event.is_free is None and event.price is None and found.is_free is not None:
        values |= {name: getattr(found, name) for name in PRICE}
    return {name: value for name, value in values.items() if value is not None}


async def _read(
    url: str, starts_at: datetime, tag_slugs: list[str], fetcher: Fetcher
) -> tuple[ExtractedEvent | None, str | None]:
    site = await read_site(url, "UTC", fetcher)
    try:
        reading = await poster.read_text(site.text, tag_slugs)
        found = poster.to_event(reading, url, url, "UTC")
    except BadRequest:
        return None, None
    # The site may still show the previous edition, with its old prices.
    if found.starts_at is None or abs(found.starts_at - starts_at) > SAME_EDITION:
        return None, None
    return found, site.image_url


async def complete(
    session_factory: async_sessionmaker[AsyncSession],
    event_id: uuid.UUID,
    fetcher: Fetcher | None = None,
) -> list[str]:
    """Fields filled in. ServiceUnavailable (quota) leaves the record to be retried."""
    async with session_factory() as session:
        event = await session.get_one(Event, event_id)
        url, starts_at = event.registration_url or event.source_url or "", event.starts_at
        tag_slugs = list(await session.scalars(select(Tag.slug).order_by(Tag.slug)))

    found = image = None
    if starts_at and not is_closed(url):
        try:
            if fetcher:
                found, image = await _read(url, starts_at, tag_slugs, fetcher)
            else:
                async with httpx.AsyncClient() as client:
                    found, image = await _read(url, starts_at, tag_slugs, Fetcher(client))
        except FetchError as exc:
            logger.info("Details not read: %s", exc)

    async with session_factory() as session, session.begin():
        event = await session.get_one(Event, event_id, with_for_update={"of": Event})
        event.details_checked_at = datetime.now(UTC)
        if found is None:
            return []
        values = _missing(event, found)
        for name, value in values.items():
            setattr(event, name, value)
        event.ai_fields = sorted({*(event.ai_fields or []), *values}) or None
        if event.image_url is None and image and image.startswith("https://"):
            event.image_url = image
        return list(values)


async def complete_batch(session_factory: async_sessionmaker[AsyncSession], limit: int) -> int:
    """Number of records visited. Stops at the first refusal from the model."""
    async with session_factory() as session:
        ids = [event.id for event in await next_events(session, limit)]
    for done, event_id in enumerate(ids):
        try:
            filled = await complete(session_factory, event_id)
        except ServiceUnavailable as exc:
            logger.warning("Details paused: %s", exc.message)
            return done
        logger.info("Details of %s: %s", event_id, ", ".join(filled) or "nothing more")
    return len(ids)
