import uuid
from datetime import UTC, datetime
from typing import Any

from pydantic import TypeAdapter
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.dto.admin import SourceIn, SourcePatch
from app.dto.collect import ExtractedEvent
from app.exceptions import BadRequest, Conflict, NotFound
from app.models import (
    Base,
    ChangeStatus,
    Country,
    Event,
    EventChange,
    EventLink,
    EventStatus,
    Source,
)


async def _get[T: Base](
    session: AsyncSession, model: type[T], id_: uuid.UUID, *, lock: bool = False
) -> T:
    row = await session.get(model, id_, with_for_update=lock)
    if row is None:
        raise NotFound()
    return row


async def _check_country(session: AsyncSession, code: str | None) -> None:
    if code and await session.get(Country, code) is None:
        raise BadRequest("Pays inconnu")


async def create_source(session: AsyncSession, data: SourceIn) -> Source:
    await _check_country(session, data.country_code)
    source = Source(
        **data.model_dump(exclude={"url"}), url=str(data.url), next_check_at=datetime.now(UTC)
    )
    session.add(source)
    try:
        await session.commit()
    except IntegrityError as exc:
        raise Conflict("Cette source existe deja") from exc
    return source


async def list_sources(session: AsyncSession) -> list[Source]:
    return list(await session.scalars(select(Source).order_by(Source.name)))


async def update_source(session: AsyncSession, source_id: uuid.UUID, data: SourcePatch) -> Source:
    source = await _get(session, Source, source_id)
    values = data.model_dump(exclude_unset=True)
    await _check_country(session, values.get("country_code"))
    if values.get("is_active") and not source.is_active:
        source.consecutive_failures, source.next_check_at = 0, datetime.now(UTC)
    for field, value in values.items():
        setattr(source, field, value)
    await session.commit()
    return source


async def check_now(session: AsyncSession, source_id: uuid.UUID) -> Source:
    """Le worker la prendra a son prochain passage, en moins d'une minute."""
    source = await _get(session, Source, source_id)
    if not source.is_active:
        raise Conflict("Source en pause : reactive-la d'abord")
    source.next_check_at = datetime.now(UTC)
    await session.commit()
    return source


async def list_events(
    session: AsyncSession, status: EventStatus, limit: int, offset: int
) -> list[Event]:
    return list(
        await session.scalars(
            select(Event)
            .where(Event.status == status)
            .order_by(Event.starts_at.asc().nulls_last(), Event.id)
            .limit(limit)
            .offset(offset)
        )
    )


async def moderate_event(session: AsyncSession, event_id: uuid.UUID, approve: bool) -> Event:
    event = await _get(session, Event, event_id, lock=True)
    if approve and event.starts_at is None:
        raise BadRequest("Impossible de publier sans date")
    event.status = EventStatus.PUBLISHED if approve else EventStatus.REJECTED
    if approve:
        event.possible_duplicate_of = None
    await session.commit()
    return event


async def merge_event(session: AsyncSession, event_id: uuid.UUID, target_id: uuid.UUID) -> Event:
    """Fusionne un doublon : ses sources alimentent desormais la fiche gardee."""
    if event_id == target_id:
        raise BadRequest("Un evenement ne peut pas etre fusionne avec lui-meme")
    event = await _get(session, Event, event_id, lock=True)
    target = await _get(session, Event, target_id, lock=True)
    for link in await session.scalars(select(EventLink).where(EventLink.event_id == event_id)):
        link.event = target
    await session.flush()
    await session.delete(event)
    await session.commit()
    return target


async def list_changes(
    session: AsyncSession, status: ChangeStatus, event_id: uuid.UUID | None, limit: int
) -> list[EventChange]:
    query = select(EventChange).where(EventChange.status == status)
    if event_id:
        query = query.where(EventChange.event_id == event_id)
    return list(await session.scalars(query.order_by(EventChange.created_at.desc()).limit(limit)))


def _typed(field: str, value: Any) -> Any:
    """Le changement est stocke en JSON : on lui rend son type (date, prix...)."""
    if field == "status":
        return EventStatus(value)
    return TypeAdapter(ExtractedEvent.model_fields[field].annotation).validate_python(value)


async def moderate_change(
    session: AsyncSession, change_id: uuid.UUID, approve: bool
) -> EventChange:
    change = await _get(session, EventChange, change_id, lock=True)
    if change.status != ChangeStatus.PENDING:
        raise Conflict("Ce changement est deja traite")
    if approve:
        event = await _get(session, Event, change.event_id, lock=True)
        setattr(event, change.field, _typed(change.field, change.new_value))
    change.status = ChangeStatus.APPLIED if approve else ChangeStatus.REJECTED
    await session.commit()
    return change
