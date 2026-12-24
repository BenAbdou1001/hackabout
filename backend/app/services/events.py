from sqlalchemy.ext.asyncio import AsyncSession

from app.dto.event import (
    CountryOut,
    CountryStats,
    CountryWithCount,
    EventFilters,
    EventOut,
    EventPage,
)
from app.exceptions import NotFound
from app.repositories import events as repo


async def list_events(session: AsyncSession, filters: EventFilters) -> EventPage:
    items, total = await repo.list_events(session, filters)
    return EventPage(
        items=[EventOut.model_validate(e) for e in items],
        total=total,
        page=filters.page,
        page_size=filters.page_size,
    )


async def get_event(session: AsyncSession, ref: str) -> EventOut:
    event = await repo.get_public_event(session, ref)
    if event is None:
        raise NotFound("Event not found")
    return EventOut.model_validate(event)


async def list_countries(session: AsyncSession) -> list[CountryWithCount]:
    return [
        CountryWithCount(
            **CountryOut.model_validate(c).model_dump(), upcoming_events=n, new_events=new
        )
        for c, n, new in await repo.countries_with_counts(session)
    ]


async def country_stats(session: AsyncSession, code: str) -> CountryStats:
    found = await repo.countries_with_counts(session, code.upper())
    if not found:
        raise NotFound("Country not found")
    [(country, total, new)] = found
    return CountryStats(
        **CountryOut.model_validate(country).model_dump(),
        upcoming_events=total,
        new_events=new,
        by_type=await repo.count_by_type(session, country.code),
    )
