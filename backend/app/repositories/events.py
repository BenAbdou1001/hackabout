import uuid
from datetime import UTC, datetime

from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.dto.event import EventFilters
from app.models.event import PUBLIC_STATUSES, Event, EventLevel
from app.models.reference import Country, Tag
from app.services.collect.extract import parse_country


def _upcoming() -> ColumnElement[bool]:
    # Depuis minuit : un evenement sans heure reste visible toute la journee.
    today = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    return func.coalesce(Event.ends_at, Event.starts_at) >= today


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _matches(word: str) -> ColumnElement[bool]:
    pattern = f"%{_escape_like(word)}%"
    columns = (Event.title, Event.description, Event.city, Event.venue, Event.organizer_name)
    found = [column.ilike(pattern, escape="\\") for column in columns]
    found.append(Event.country.has(Country.name.ilike(pattern, escape="\\")))
    # "Germany" ou "allemagne" ; les mots courts comme "it" ou "de" sont aussi des codes de pays.
    if (len(word) > 3 or word.lower() in ("usa", "uk")) and (code := parse_country(word)):
        found.append(Event.country_code == code)
    return or_(*found)


def _conditions(f: EventFilters) -> list[ColumnElement[bool]]:
    where: list[ColumnElement[bool]] = [Event.status.in_(PUBLIC_STATUSES)]
    if f.country:
        where.append(Event.country_code == f.country.upper())
    if f.region:
        where.append(Event.country.has(Country.region == f.region))
    if f.type:
        where.append(Event.type == f.type)
    if f.format:
        where.append(Event.format == f.format)
    if f.is_free is not None:
        where.append(Event.is_free.is_(f.is_free))
    if f.open_to_all is not None:
        where.append(Event.open_to_all.is_(f.open_to_all))
    if f.level:
        where.append(Event.level.in_([f.level, EventLevel.ALL]))
    if f.featured is not None:
        where.append(Event.is_featured.is_(f.featured))
    if f.organizer:
        where.append(Event.organizer_id == f.organizer)
    if f.tags:
        where.append(Event.tags.any(Tag.slug.in_(f.tags)))
    if f.date_from:
        where.append(func.coalesce(Event.ends_at, Event.starts_at) >= f.date_from)
    if f.date_to:
        where.append(Event.starts_at <= f.date_to)
    if not f.include_past and not f.date_from:
        where.append(_upcoming())
    # Chaque mot doit se trouver quelque part : "react paris" trouve React Conf a Paris.
    where += [_matches(word) for word in (f.q or "").split()]
    return where


async def list_events(session: AsyncSession, f: EventFilters) -> tuple[list[Event], int]:
    where = _conditions(f)
    total = await session.scalar(select(func.count()).select_from(Event).where(*where))
    rows = await session.scalars(
        select(Event)
        .where(*where)
        .order_by(Event.starts_at.asc().nulls_last(), Event.id)
        .offset((f.page - 1) * f.page_size)
        .limit(f.page_size)
    )
    return list(rows), total or 0


async def get_public_event(session: AsyncSession, event_id: uuid.UUID) -> Event | None:
    return await session.scalar(
        select(Event).where(Event.id == event_id, Event.status.in_(PUBLIC_STATUSES))
    )


async def countries_with_counts(session: AsyncSession) -> list[tuple[Country, int]]:
    count = func.count(Event.id)
    rows = await session.execute(
        select(Country, count)
        .outerjoin(
            Event,
            and_(
                Event.country_code == Country.code,
                Event.status.in_(PUBLIC_STATUSES),
                _upcoming(),
            ),
        )
        .group_by(Country.code)
        .order_by(count.desc(), Country.name)
    )
    return [(country, n) for country, n in rows]


async def list_tags(session: AsyncSession) -> list[Tag]:
    return list(await session.scalars(select(Tag).order_by(Tag.name)))
