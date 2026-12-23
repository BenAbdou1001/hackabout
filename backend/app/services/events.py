import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.dto.event import CountryOut, CountryWithCount, EventFilters, EventOut, EventPage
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


async def get_event(session: AsyncSession, event_id: uuid.UUID) -> EventOut:
    event = await repo.get_public_event(session, event_id)
    if event is None:
        raise NotFound("Evenement introuvable")
    return EventOut.model_validate(event)


async def list_countries(session: AsyncSession) -> list[CountryWithCount]:
    return [
        CountryWithCount(**CountryOut.model_validate(c).model_dump(), upcoming_events=n)
        for c, n in await repo.countries_with_counts(session)
    ]
