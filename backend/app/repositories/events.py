import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.dto.event import EventFilters
from app.models.event import PUBLIC_STATUSES, Event, EventLevel
from app.models.reference import Country, Tag
from app.services.collect.extract import parse_country

NEW_FOR = timedelta(hours=48)


def _upcoming() -> ColumnElement[bool]:
    # Depuis minuit : un evenement sans heure reste visible toute la journee.
    today = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    return func.coalesce(Event.ends_at, Event.starts_at) >= today


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _in_region(region: str) -> ColumnElement[bool]:
    if region == "mena":
        return or_(Country.region == "middle_east", Country.subregion == "North Africa")
    return Country.region == region


def _matches(word: str) -> ColumnElement[bool]:
    pattern = f"%{_escape_like(word)}%"
    columns = (Event.title, Event.description, Event.city, Event.venue, Event.organizer_name)
    found = [column.ilike(pattern, escape="\\") for column in columns]
    found += [
        Event.country.has(name.ilike(pattern, escape="\\"))
        for name in (Country.name, Country.name_fr)
    ]
    # "Germany" ou "allemagne" ; les mots courts comme "it" ou "de" sont aussi des codes de pays.
    if (len(word) > 3 or word.lower() in ("usa", "uk")) and (code := parse_country(word)):
        found.append(Event.country_code == code)
    return or_(*found)


def _conditions(f: EventFilters) -> list[ColumnElement[bool]]:
    where: list[ColumnElement[bool]] = [Event.status.in_(PUBLIC_STATUSES)]
    if f.country:
        where.append(Event.country_code == f.country.upper())
    if f.region:
        where.append(Event.country.has(_in_region(f.region.lower())))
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


async def get_public_event(session: AsyncSession, ref: str) -> Event | None:
    try:
        same = Event.id == uuid.UUID(ref)
    except ValueError:
        same = Event.slug == ref
    return await session.scalar(select(Event).where(same, Event.status.in_(PUBLIC_STATUSES)))


async def countries_with_counts(
    session: AsyncSession, code: str | None = None
) -> list[tuple[Country, int, int]]:
    """(pays, events a venir, dont ajoutes depuis 48 h)."""
    count = func.count(Event.id)
    recent = Event.created_at > datetime.now(UTC) - NEW_FOR
    query = (
        select(Country, count, count.filter(recent))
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
    if code:
        query = query.where(Country.code == code)
    return [(country, total, new) for country, total, new in await session.execute(query)]


async def count_by_type(session: AsyncSession, code: str) -> dict[str, int]:
    rows = await session.execute(
        select(Event.type, func.count())
        .where(Event.country_code == code, Event.status.in_(PUBLIC_STATUSES), _upcoming())
        .group_by(Event.type)
        .order_by(func.count().desc())
    )
    return {type_: total for type_, total in rows}


async def list_tags(session: AsyncSession) -> list[Tag]:
    return list(await session.scalars(select(Tag).order_by(Tag.name)))
