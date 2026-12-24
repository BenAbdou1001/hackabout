"""Fait passer les evenements lus dans la base : nouveaux, doublons, changements, disparitions."""

import re
import unicodedata
from datetime import UTC, datetime, timedelta
from difflib import SequenceMatcher
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.dto.collect import ExtractedEvent
from app.models import (
    ChangeStatus,
    Country,
    Event,
    EventChange,
    EventFormat,
    EventLink,
    EventStatus,
    Source,
    SourceKind,
    Tag,
)
from app.services.notifications import notify_followers

# Une erreur sur ces champs fait rater l'evenement : moderation si la source n'est pas fiable.
SENSITIVE = {
    "starts_at", "ends_at", "registration_deadline", "format", "country_code", "city", "venue",
    "is_free", "price", "currency", "status",
}  # fmt: skip
NOT_COLUMNS = {"key", "page_url", "cancelled", "tags", "doubts"}
MISSING_BEFORE_DOUBT = 2
INGEST_LOCK = 724_001


def normalize_title(title: str) -> str:
    text_ = unicodedata.normalize("NFKD", title.lower())
    text_ = "".join(c for c in text_ if not unicodedata.combining(c))
    return re.sub(r"[\W_]+", " ", text_).strip()


def _same_start(a: str, b: str) -> bool:
    """Meme titre, ou l'un est l'autre suivi d'un sous-titre."""
    short, long = sorted((a.split(), b.split()), key=len)
    return a == b or (len(short) >= 3 and long[: len(short)] == short)


def _same_page(a: str | None, b: str | None) -> bool:
    def simple(url: str | None) -> str:
        return re.sub(r"^https?://(www\.)?|[?#].*$", "", url or "").rstrip("/").lower()

    return bool(simple(a)) and simple(a) == simple(b)


def _core(title: str) -> str:
    """ "Mobile Makers 2027", "Mobile Makers" et "MobileMakers" designent le meme event."""
    return re.sub(r"20\d\d|\W", "", title)


def _without_year(title: str) -> str:
    return re.sub(r"\b(20\d\d|\d\d)\b", " ", title).strip()


def _columns(data: ExtractedEvent) -> dict[str, Any]:
    return {k: v for k, v in data.model_dump().items() if k not in NOT_COLUMNS}


async def lock(session: AsyncSession) -> None:
    """Une seule ecriture a la fois, sinon deux sources creeraient le meme evenement en double."""
    await session.execute(text("SELECT pg_advisory_xact_lock(:id)"), {"id": INGEST_LOCK})


async def find_duplicate(
    session: AsyncSession, data: ExtractedEvent
) -> tuple[Event | None, Event | None]:
    """(doublon certain, doublon possible) parmi les evenements du meme jour."""
    if data.starts_at is None:
        return None, None
    nearby = await session.scalars(
        select(Event).where(
            func.abs(func.extract("epoch", Event.starts_at - data.starts_at)) < 24 * 3600,
        )
    )
    title, possible = normalize_title(data.title), None
    for event in nearby:
        rejected = event.status == EventStatus.REJECTED
        if data.country_code and event.country_code and data.country_code != event.country_code:
            continue
        other = normalize_title(event.title)
        cities = [normalize_title(c) for c in (data.city, event.city) if c]
        same_city = len(cities) == 2 and cities[0] == cities[1]
        # "Alger" et "Algiers" se ressemblent, "Lagos" et "Abuja" non.
        far = len(cities) == 2 and SequenceMatcher(None, *cities).ratio() < 0.6
        both_online = data.format == event.format == EventFormat.ONLINE
        if _core(title) == _core(other) != "" and (same_city or both_online):
            return event, None
        # Meme site officiel, meme jour et un mot du titre en commun.
        words = set(_without_year(title).split()) & set(_without_year(other).split())
        if words and _same_page(data.registration_url, event.registration_url):
            return event, None
        if rejected or far:
            continue
        if _same_start(title, other) or SequenceMatcher(None, title, other).ratio() >= 0.8:
            possible = possible or event
    return None, possible


async def create_event(
    session: AsyncSession, data: ExtractedEvent, *, publish: bool, duplicate_of: Event | None = None
) -> Event:
    event = Event(
        **_columns(data),
        source_url=data.page_url,
        status=EventStatus.PUBLISHED if publish else EventStatus.PENDING,
        possible_duplicate_of=duplicate_of.id if duplicate_of else None,
    )
    event.tags = list(await session.scalars(select(Tag).where(Tag.slug.in_(data.tags))))
    session.add(event)
    await session.flush()
    return event


async def _fill_from_source(session: AsyncSession, source: Source, data: ExtractedEvent) -> None:
    if data.country_code and await session.get(Country, data.country_code) is None:
        data.country_code = None
    # Les pages GDG indiquent les Etats-Unis quand le club n'a pas rempli son pays.
    if data.country_code == "US" and source.country_code:
        data.country_code = source.country_code
    if data.country_code is None and data.format != EventFormat.ONLINE:
        data.country_code = source.country_code
    # Le nom que l'admin a donne au club est plus precis que celui de la plateforme.
    data.organizer_name = source.organizer_name or data.organizer_name


def _is_complete(data: ExtractedEvent) -> bool:
    return bool(data.starts_at and (data.country_code or data.format == EventFormat.ONLINE))


async def _record(
    session: AsyncSession, source: Source, event: Event, field: str, old: Any, new: Any, apply: bool
) -> None:
    session.add(
        EventChange(
            event_id=event.id,
            source_id=source.id,
            field=field,
            old_value=old,
            new_value=new,
            status=ChangeStatus.APPLIED if apply else ChangeStatus.PENDING,
        )
    )


async def _update(
    session: AsyncSession, source: Source, link: EventLink, data: ExtractedEvent
) -> bool:
    event, before = link.event, link.payload
    after = data.model_dump(mode="json")
    values = _columns(data)
    changed = False
    applied: set[str] = set()
    # Une fiche pas encore visible se met a jour sans risque.
    free_edit = source.is_trusted or event.status == EventStatus.PENDING
    for field, value in values.items():
        # Un champ qui disparait n'est pas une information : on garde l'ancien.
        if after[field] == before.get(field) or value is None:
            continue
        changed = True
        apply = free_edit or field not in SENSITIVE
        if apply:
            setattr(event, field, value)
            applied.add(field)
        await _record(session, source, event, field, before.get(field), after[field], apply)

    if data.cancelled != before.get("cancelled", False) and event.status != EventStatus.REJECTED:
        changed = True
        # Une annulation annoncee puis retiree republie la fiche.
        new = EventStatus.CANCELLED if data.cancelled else EventStatus.PUBLISHED
        apply = source.is_trusted and event.status != EventStatus.PENDING
        await _record(session, source, event, "status", event.status, new, apply)
        if apply:
            event.status = new
            applied.add("status")

    if applied:
        await notify_followers(session, event, applied)

    # On garde les anciennes valeurs des champs disparus, pour comparer juste la prochaine fois.
    kept = {k: before[k] for k in after if after[k] is None and before.get(k) is not None}
    link.payload = after | kept
    return changed


async def ingest(
    session: AsyncSession,
    source: Source,
    found: list[ExtractedEvent],
    unchanged_keys: set[str],
) -> bool:
    """Enregistre une visite complete. Renvoie True si quelque chose a change."""
    await lock(session)
    links = {
        link.key: link
        for link in await session.scalars(select(EventLink).where(EventLink.source_id == source.id))
    }
    changed = False
    for data in found:
        await _fill_from_source(session, source, data)
        link = links.get(data.key)
        if link is not None:
            changed |= await _update(session, source, link, data)
            continue

        end = data.ends_at or data.starts_at
        if end and end < datetime.now(UTC) - timedelta(days=1):
            continue  # deja fini quand on le decouvre : rien a annoncer

        changed = True
        event, possible = await find_duplicate(session, data)
        if event is None:
            # Une affiche lue par un modele passe toujours devant un humain.
            publish = (
                source.is_trusted
                and source.kind != SourceKind.INSTAGRAM
                and _is_complete(data)
                and not possible
                and not data.cancelled
            )
            event = await create_event(session, data, publish=publish, duplicate_of=possible)
        link = EventLink(
            event=event,
            source_id=source.id,
            key=data.key,
            page_url=data.page_url,
            payload=data.model_dump(mode="json"),
        )
        session.add(link)
        links[data.key] = link

    seen = {data.key for data in found} | unchanged_keys
    changed |= await _track_missing(session, source, links, seen)
    return changed


async def _track_missing(
    session: AsyncSession, source: Source, links: dict[str, EventLink], seen: set[str]
) -> bool:
    changed = False
    now = datetime.now(UTC)
    for key, link in links.items():
        event = link.event
        if key in seen:
            link.missing_count = 0
            if event.status == EventStatus.TO_CONFIRM:
                await _record(
                    session, source, event, "status", event.status, EventStatus.PUBLISHED, True
                )
                event.status, changed = EventStatus.PUBLISHED, True
                await notify_followers(session, event, {"status"})
            continue
        end = event.ends_at or event.starts_at
        if end is None or end < now - timedelta(days=1):
            continue  # un evenement passe quitte normalement la liste
        link.missing_count += 1
        if link.missing_count < MISSING_BEFORE_DOUBT or event.status != EventStatus.PUBLISHED:
            continue
        still_listed = await session.scalar(
            select(EventLink.id)
            .where(
                EventLink.event_id == event.id,
                EventLink.id != link.id,
                EventLink.missing_count == 0,
            )
            .limit(1)
        )
        if still_listed is None:
            await _record(
                session, source, event, "status", event.status, EventStatus.TO_CONFIRM, True
            )
            event.status, changed = EventStatus.TO_CONFIRM, True
            await notify_followers(session, event, {"status"})
    return changed
