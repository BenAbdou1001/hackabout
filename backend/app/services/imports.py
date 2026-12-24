"""Manual import: a poster or a link becomes a record in moderation."""

import uuid

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.dto.collect import ExtractedEvent
from app.exceptions import BadRequest
from app.models import Country, Event, Tag
from app.services import poster
from app.services.collect.extract import events_from_html
from app.services.collect.fetcher import Fetcher, FetchError, NotAllowed
from app.services.collect.ingest import create_event, find_duplicate, lock
from app.services.collect.site import visible_text

TIMEZONE = "Africa/Algiers"
MAX_IMAGE = 5 * 1024 * 1024


async def _tag_slugs(session: AsyncSession) -> list[str]:
    slugs = list(await session.scalars(select(Tag.slug).order_by(Tag.slug)))
    await session.rollback()  # nothing open in the database during external calls
    return slugs


async def _save(session: AsyncSession, data: ExtractedEvent, source_url: str | None) -> Event:
    """Always moderated, even for a certain duplicate: a human compares and merges."""
    await lock(session)
    if data.country_code and await session.get(Country, data.country_code) is None:
        data.country_code = None
    certain, possible = await find_duplicate(session, data)
    event = await create_event(session, data, publish=False, duplicate_of=certain or possible)
    event.source_url = source_url
    await session.commit()
    await session.refresh(event, ["country", "tags"])
    return event


async def import_events(session: AsyncSession, items: list[ExtractedEvent]) -> tuple[int, int]:
    """(added, already known). List checked by a human, so published directly."""
    added = 0
    await lock(session)
    for data in items:
        certain, possible = await find_duplicate(session, data)
        if certain or possible:
            continue
        await create_event(session, data, publish=True)
        added += 1
    await session.commit()
    return added, len(items) - added


async def import_poster(
    session: AsyncSession, image: bytes, caption: str | None, source_url: str | None
) -> tuple[Event, list[str]]:
    reading = await poster.read_poster(image, caption, await _tag_slugs(session))
    data = poster.to_event(reading, f"poster:{uuid.uuid4()}", source_url or "", TIMEZONE)
    return await _save(session, data, source_url), reading.doubts


async def _fetch(url: str) -> tuple[str, str]:
    try:
        async with httpx.AsyncClient() as client:
            page = await Fetcher(client).get(url)
    except NotAllowed as exc:
        raise BadRequest("This site does not allow reading: send the poster instead") from exc
    except FetchError as exc:
        raise BadRequest("Unreadable page: send the poster instead") from exc
    if page.gone:
        raise BadRequest("Page not found")
    return page.url, page.text


async def import_link(session: AsyncSession, url: str) -> tuple[Event, list[str]]:
    slugs = await _tag_slugs(session)
    final_url, html = await _fetch(url)
    # Structured data first: free and more reliable.
    found = events_from_html(html, final_url, TIMEZONE)
    if len(found) > 1:
        raise BadRequest("This page lists several events: add it as a source")
    if found:
        return await _save(session, found[0], final_url), []
    reading = await poster.read_text(visible_text(html), slugs)
    data = poster.to_event(reading, final_url, final_url, TIMEZONE)
    return await _save(session, data, final_url), reading.doubts
