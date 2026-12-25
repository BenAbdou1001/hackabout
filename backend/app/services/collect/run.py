"""Visit a source: download, extract, store, schedule the next one."""

import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

import httpx
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config import settings
from app.dto.collect import ExtractedEvent
from app.logger import logger
from app.models import Event, EventLink, SeenPost, Source, SourceKind, Tag
from app.services.collect import dzevent, hackathons, instagram, opendata, site, sitemap
from app.services.collect.extract import events_from_html, events_from_ics, links_from_html
from app.services.collect.fetcher import Fetcher, FetchError, NotReady
from app.services.collect.ingest import ingest

MIN_INTERVAL, MAX_INTERVAL = 6, 24 * 7
FAILURES_BEFORE_PAUSE = 5


class SourceBroken(Exception):
    """The source responds, but its content looks like an outage."""


@dataclass
class Visit:
    events: list[ExtractedEvent] = field(default_factory=list)
    unchanged_keys: set[str] = field(default_factory=set)
    skipped_past: int = 0
    already_read: int = 0
    read_keys: set[str] = field(default_factory=set)
    more: bool = False  # some pages are still to be read
    not_modified: bool = False
    etag: str | None = None
    last_modified: str | None = None

    @property
    def total(self) -> int:
        return len(self.events) + len(self.unchanged_keys) + self.skipped_past + self.already_read


async def visit(source: Source, known: list[EventLink], fetcher: Fetcher) -> Visit:
    if source.kind == SourceKind.DZEVENT:
        return Visit(events=await dzevent.fetch_events(source.url, source.timezone, fetcher))
    if source.kind == SourceKind.OPENDATA:
        return Visit(events=await opendata.fetch_events(source.url, fetcher))
    single = source.follow_links is None
    # On a listing page, a 304 says nothing about the events: always read the list again.
    page = await fetcher.get(
        source.url,
        etag=source.etag if single else None,
        last_modified=source.last_modified if single else None,
    )
    if page.gone:
        raise SourceBroken(f"Page not found ({page.status})")
    if page.not_modified:
        return Visit(not_modified=True, etag=source.etag, last_modified=source.last_modified)

    result = Visit(etag=page.etag, last_modified=page.last_modified)
    if source.kind == SourceKind.ICS:
        try:
            result.events = events_from_ics(page.text, page.url, source.timezone)
        except ValueError as exc:
            raise SourceBroken(f"Unreadable calendar: {exc}") from exc
        return result

    result.events = events_from_html(page.text, page.url, source.timezone)
    if single:
        return result

    links = links_from_html(
        page.text, page.url, source.follow_links or "", settings.MAX_LINKS_PER_SOURCE
    )
    today = datetime.now(UTC) - timedelta(days=1)
    past, upcoming = set(), []
    for link in known:
        end = link.event.ends_at or link.event.starts_at
        if end and end < today:
            past.add(link.key)
        elif link.key.startswith("http"):
            upcoming.append(link.key)
    # An upcoming event that left the list is visited directly before concluding.
    urls = dict.fromkeys(links + upcoming)
    listed = {e.key for e in result.events}
    for url in urls:
        if url in listed:
            continue
        if url in past:
            result.skipped_past += 1
            continue
        try:
            detail = await fetcher.get(url)
        except FetchError as exc:
            # One broken page does not block the others, and is not a disappearance.
            logger.warning("%s: page skipped, %s", source.name, exc)
            result.unchanged_keys.add(url)
            continue
        if detail.gone:
            continue
        found = events_from_html(detail.text, detail.url, source.timezone)
        if len(found) == 1:
            found[0].key = url  # stable even if the page redirects
        result.events.extend(found)
    return result


async def visit_instagram(
    source: Source,
    known: list[EventLink],
    seen: set[str],
    tag_slugs: list[str],
    fetcher: Fetcher,
) -> Visit:
    reading = await instagram.read_posts(source, seen, tag_slugs, fetcher)
    return Visit(
        events=reading.events,
        # A post moving down the profile is not an event that disappeared.
        unchanged_keys={link.key for link in known},
        already_read=len(seen),
        read_keys=reading.read_keys,
    )


async def visit_sitemap(source: Source, seen: set[str], fetcher: Fetcher) -> Visit:
    reading = await sitemap.read_pages(source.url, source.timezone, seen, fetcher)
    return Visit(
        events=reading.events,
        unchanged_keys=reading.listed - {e.key for e in reading.events},
        read_keys=reading.read_keys,
        more=reading.more,
    )


async def visit_hackathons(
    source: Source, known: list[EventLink], seen: set[str], fetcher: Fetcher
) -> Visit:
    reading = await hackathons.read_list(source.url, seen, fetcher)
    return Visit(
        events=reading.events,
        # These lists drop a hackathon once its registration closes: it still takes place.
        unchanged_keys={link.key for link in known} | reading.listed,
        read_keys=reading.read_keys,
        more=reading.more,
    )


async def visit_page(
    source: Source,
    known: list[EventLink],
    seen: set[str],
    tag_slugs: list[str],
    fetcher: Fetcher,
) -> Visit:
    event, fingerprint = await site.read_official_page(
        source.url, source.timezone, seen, tag_slugs, fetcher
    )
    return Visit(
        events=[event] if event else [],
        # A redesigned or unreadable site does not announce a cancellation.
        unchanged_keys={link.key for link in known},
        already_read=1,
        read_keys={fingerprint} if fingerprint else set(),
    )


def next_interval(current: int, changed: bool, event_soon: bool) -> int:
    """More often when things change or an event is near, less often otherwise."""
    if event_soon:
        return MIN_INTERVAL
    target = current // 2 if changed else current * 3 // 2
    return max(MIN_INTERVAL, min(MAX_INTERVAL, target))


async def _known_links(session: AsyncSession, source_id: uuid.UUID) -> list[EventLink]:
    return list(await session.scalars(select(EventLink).where(EventLink.source_id == source_id)))


async def check_source(
    session_factory: async_sessionmaker[AsyncSession],
    source_id: uuid.UUID,
    fetcher: Fetcher | None = None,
) -> None:
    # No open transaction during downloads, which can be long.
    async with session_factory() as session:
        source = await session.get(Source, source_id)
        if source is None or not source.is_active:
            return
        known = await _known_links(session, source_id)
        seen = set(
            await session.scalars(select(SeenPost.key).where(SeenPost.source_id == source_id))
        )
        tag_slugs = list(await session.scalars(select(Tag.slug).order_by(Tag.slug)))

    async def run(fetcher: Fetcher) -> Visit:
        if source.kind == SourceKind.INSTAGRAM:
            return await visit_instagram(source, known, seen, tag_slugs, fetcher)
        if source.kind == SourceKind.PAGE:
            return await visit_page(source, known, seen, tag_slugs, fetcher)
        if source.kind == SourceKind.SITEMAP:
            return await visit_sitemap(source, seen, fetcher)
        if source.kind == SourceKind.OPENDATA and hackathons.handles(source.url):
            return await visit_hackathons(source, known, seen, fetcher)
        return await visit(source, known, fetcher)

    try:
        if fetcher:
            result = await run(fetcher)
        else:
            async with httpx.AsyncClient() as client:
                result = await run(Fetcher(client))
        if not result.not_modified and not result.total and source.last_event_count:
            raise SourceBroken(f"0 events found, down from {source.last_event_count}")
    except (FetchError, SourceBroken) as exc:
        await _save_failure(session_factory, source_id, str(exc), ours=isinstance(exc, NotReady))
        return

    now = datetime.now(UTC)
    async with session_factory() as session, session.begin():
        source = await session.get_one(Source, source_id)
        changed = False
        if not result.not_modified:
            changed = await ingest(session, source, result.events, result.unchanged_keys)
            source.last_event_count = result.total
        if result.read_keys:
            await session.execute(
                insert(SeenPost)
                .values([{"source_id": source_id, "key": key} for key in result.read_keys])
                .on_conflict_do_nothing()
            )
        soon = await session.scalar(
            select(Event.id)
            .join(EventLink, EventLink.event_id == Event.id)
            .where(
                EventLink.source_id == source_id,
                Event.starts_at.between(now, now + timedelta(days=7)),
            )
            .limit(1)
        )
        source.etag, source.last_modified = result.etag, result.last_modified
        source.interval_hours = next_interval(source.interval_hours, changed, soon is not None)
        source.last_checked_at = now
        source.next_check_at = now + timedelta(hours=1 if result.more else source.interval_hours)
        source.consecutive_failures, source.last_error = 0, None
    logger.info("%s: %d event(s), changed=%s", source.name, len(result.events), changed)


async def _save_failure(
    session_factory: async_sessionmaker[AsyncSession],
    source_id: uuid.UUID,
    error: str,
    ours: bool = False,
) -> None:
    """`ours`: key or quota problem, to retry without ever pausing the source."""
    now = datetime.now(UTC)
    async with session_factory() as session, session.begin():
        source = await session.get_one(Source, source_id)
        if not ours:
            source.consecutive_failures += 1
        source.last_error = error[:1000]
        source.last_checked_at = now
        hours = MIN_INTERVAL if ours else min(2**source.consecutive_failures, 48)
        source.next_check_at = now + timedelta(hours=hours)
        if source.consecutive_failures >= FAILURES_BEFORE_PAUSE:
            source.is_active = False
    logger.warning("%s: failure %d, %s", source.name, source.consecutive_failures, error)
