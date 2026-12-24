import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from pydantic import TypeAdapter
from pydantic_core import to_jsonable_python
from sqlalchemy import func, literal, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.dto.admin import SourceIn, SourcePatch
from app.dto.collect import ExtractedEvent
from app.exceptions import BadRequest, Conflict, NotFound
from app.models import (
    Base,
    Bookmark,
    ChangeStatus,
    Country,
    Event,
    EventChange,
    EventLink,
    EventReport,
    EventStatus,
    NotificationType,
    Source,
    SourceKind,
    Tag,
)
from app.services.collect import instagram, opendata
from app.services.notifications import notify_followers, notify_organizer

EDITABLE = set(ExtractedEvent.model_fields) - {
    "key",
    "page_url",
    "cancelled",
    "tags",
    "doubts",
    "ai_fields",
}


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
    if data.kind == SourceKind.INSTAGRAM:
        instagram.username(str(data.url))
    if data.kind == SourceKind.OPENDATA:
        opendata.check_url(str(data.url))
    source = Source(
        **data.model_dump(exclude={"url"}), url=str(data.url), next_check_at=datetime.now(UTC)
    )
    session.add(source)
    try:
        await session.commit()
    except IntegrityError as exc:
        raise Conflict("Cette source existe deja") from exc
    return source


async def import_sources(session: AsyncSession, items: list[SourceIn]) -> tuple[int, int]:
    """(ajoutees, deja presentes). Relancer l'import n'ajoute rien en double."""
    if any(i.kind == SourceKind.INSTAGRAM for i in items) and not (
        settings.INSTAGRAM_USER_ID and settings.INSTAGRAM_ACCESS_TOKEN and settings.GEMINI_API_KEY
    ):
        raise BadRequest(
            "Remplis d'abord INSTAGRAM_USER_ID, INSTAGRAM_ACCESS_TOKEN et GEMINI_API_KEY dans .env"
        )
    known = set(await session.scalars(select(Source.url)))
    new = [item for item in items if str(item.url) not in known]
    for item in new:
        await create_source(session, item)
    return len(new), len(items) - len(new)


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
            .where(
                Event.status == status,
                # Inutile de relire un event deja fini.
                or_(
                    Event.status != EventStatus.PENDING,
                    func.coalesce(Event.ends_at, Event.starts_at).is_(None),
                    func.coalesce(Event.ends_at, Event.starts_at)
                    > datetime.now(UTC) - timedelta(days=1),
                ),
            )
            .order_by(Event.starts_at.asc().nulls_last(), Event.id)
            .limit(limit)
            .offset(offset)
        )
    )


async def event_doubts(session: AsyncSession, event_id: uuid.UUID) -> list[str]:
    payloads = await session.scalars(
        select(EventLink.payload).where(EventLink.event_id == event_id)
    )
    return [doubt for payload in payloads for doubt in payload.get("doubts", [])]


async def moderate_event(session: AsyncSession, event_id: uuid.UUID, approve: bool) -> Event:
    event = await _get(session, Event, event_id, lock=True)
    if approve and event.starts_at is None:
        raise BadRequest("Impossible de publier sans date")
    if event.status == (EventStatus.PUBLISHED if approve else EventStatus.REJECTED):
        raise Conflict("Deja fait")
    event.status = EventStatus.PUBLISHED if approve else EventStatus.REJECTED
    if approve:
        event.possible_duplicate_of = None
    await notify_organizer(
        session,
        event,
        NotificationType.SUBMISSION_APPROVED if approve else NotificationType.SUBMISSION_REJECTED,
    )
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
    followers = select(Bookmark.user_id, literal(target.id)).where(Bookmark.event_id == event_id)
    await session.execute(
        insert(Bookmark).from_select(["user_id", "event_id"], followers).on_conflict_do_nothing()
    )
    if target.organizer_id is None:
        target.organizer_id = event.organizer_id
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


async def _set_field(session: AsyncSession, event: Event, field: str, value: Any) -> None:
    if field == "tags":
        event.tags = list(await session.scalars(select(Tag).where(Tag.slug.in_(value))))
    else:
        setattr(event, field, _typed(field, value))


async def edit_field(session: AsyncSession, event_id: uuid.UUID, field: str, value: Any) -> Event:
    """Correction a la main. `value` a None efface le champ."""
    if field not in EDITABLE:
        raise BadRequest(f"Champs modifiables : {', '.join(sorted(EDITABLE))}")
    event = await _get(session, Event, event_id, lock=True)
    if field == "country_code":
        await _check_country(session, value)
    if value is None and field in ("title", "type"):
        raise BadRequest("Ce champ est obligatoire")
    if value is None and field == "starts_at" and event.status != EventStatus.PENDING:
        raise BadRequest("Un event publie doit garder une date")
    old = getattr(event, field)
    await _set_field(session, event, field, value)
    new = getattr(event, field)
    if new != old:
        session.add(
            EventChange(
                event_id=event.id,
                field=field,
                old_value=to_jsonable_python(old),
                new_value=to_jsonable_python(new),
                status=ChangeStatus.APPLIED,
            )
        )
        await notify_followers(session, event, {field})
    await session.commit()
    return event


async def set_featured(session: AsyncSession, event_id: uuid.UUID, featured: bool) -> Event:
    event = await _get(session, Event, event_id)
    event.is_featured = featured
    await session.commit()
    return event


async def list_reports(session: AsyncSession, limit: int) -> list[EventReport]:
    return list(
        await session.scalars(
            select(EventReport)
            .where(EventReport.handled.is_(False))
            .order_by(EventReport.created_at)
            .limit(limit)
        )
    )


async def close_report(session: AsyncSession, report_id: uuid.UUID) -> None:
    (await _get(session, EventReport, report_id)).handled = True
    await session.commit()


async def moderate_change(
    session: AsyncSession, change_id: uuid.UUID, approve: bool
) -> EventChange:
    change = await _get(session, EventChange, change_id, lock=True)
    if change.status != ChangeStatus.PENDING:
        raise Conflict("Ce changement est deja traite")
    if approve:
        event = await _get(session, Event, change.event_id, lock=True)
        await _set_field(session, event, change.field, change.new_value)
        await notify_followers(session, event, {change.field})
    if change.source_id is None:
        await notify_organizer(
            session,
            await _get(session, Event, change.event_id),
            NotificationType.CHANGE_APPROVED if approve else NotificationType.CHANGE_REJECTED,
            [change.field],
        )
    change.status = ChangeStatus.APPLIED if approve else ChangeStatus.REJECTED
    await session.commit()
    return change
