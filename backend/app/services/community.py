"""What a logged-in user can do: bookmarks, reports, club profile and events."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.dto.collect import ExtractedEvent
from app.dto.community import (
    EventEdit,
    EventSubmission,
    MyEventOut,
    OrganizerIn,
    ReportIn,
    check_consistency,
)
from app.dto.event import EventOut
from app.exceptions import BadRequest, Conflict, Forbidden, NotFound
from app.models import (
    Bookmark,
    ChangeStatus,
    Country,
    Event,
    EventChange,
    EventFormat,
    EventLink,
    EventReport,
    EventStatus,
    Organizer,
    Source,
    Tag,
    User,
)
from app.models.event import PUBLIC_STATUSES
from app.repositories import events as events_repo
from app.services import rate_limit
from app.services.collect.ingest import create_event, find_duplicate, lock
from app.services.notifications import notify_followers

# A report triggers a new visit of the sources, but no more often than this.
RECHECK_AFTER = timedelta(hours=1)


async def _public_event(session: AsyncSession, event_id: uuid.UUID) -> Event:
    event = await events_repo.get_public_event(session, str(event_id))
    if event is None:
        raise NotFound("Event not found")
    return event


async def _check_country(session: AsyncSession, code: str | None) -> None:
    if code and await session.get(Country, code) is None:
        raise BadRequest("Unknown country")


async def _load_tags(session: AsyncSession, slugs: list[str]) -> list[Tag]:
    tags = list(await session.scalars(select(Tag).where(Tag.slug.in_(slugs))))
    if len(tags) != len(set(slugs)):
        raise BadRequest("Unknown tag")
    return tags


# --- Bookmarks ---


async def add_bookmark(session: AsyncSession, user: User, event_id: uuid.UUID) -> None:
    await _public_event(session, event_id)
    await session.execute(
        insert(Bookmark).values(user_id=user.id, event_id=event_id).on_conflict_do_nothing()
    )
    await session.commit()


async def remove_bookmark(session: AsyncSession, user: User, event_id: uuid.UUID) -> None:
    await session.execute(
        delete(Bookmark).where(Bookmark.user_id == user.id, Bookmark.event_id == event_id)
    )
    await session.commit()


async def list_bookmarks(session: AsyncSession, user: User, limit: int, offset: int) -> list[Event]:
    return list(
        await session.scalars(
            select(Event)
            .join(Bookmark, Bookmark.event_id == Event.id)
            .where(Bookmark.user_id == user.id, Event.status.in_(PUBLIC_STATUSES))
            .order_by(Event.starts_at.asc().nulls_last(), Event.id)
            .limit(limit)
            .offset(offset)
        )
    )


# --- Reports ---


async def report_event(
    session: AsyncSession, user: User, event_id: uuid.UUID, data: ReportIn
) -> None:
    await rate_limit.hit(session, "report", str(user.id), 20)
    await _public_event(session, event_id)
    values = {**data.model_dump(), "handled": False}
    await session.execute(
        insert(EventReport)
        .values(id=uuid.uuid4(), event_id=event_id, user_id=user.id, **values)
        .on_conflict_do_update(index_elements=["event_id", "user_id"], set_=values)
    )
    now = datetime.now(UTC)
    await session.execute(
        update(Source)
        .where(
            Source.id.in_(select(EventLink.source_id).where(EventLink.event_id == event_id)),
            Source.is_active,
            Source.last_checked_at < now - RECHECK_AFTER,
            Source.next_check_at > now,
        )
        .values(next_check_at=now)
    )
    await session.commit()


# --- Organizer profile ---


async def get_organizer(session: AsyncSession, organizer_id: uuid.UUID) -> Organizer:
    organizer = await session.get(Organizer, organizer_id)
    if organizer is None:
        raise NotFound("Organizer not found")
    return organizer


async def my_organizer(session: AsyncSession, user: User) -> Organizer:
    organizer = await session.scalar(select(Organizer).where(Organizer.user_id == user.id))
    if organizer is None:
        raise NotFound("No organizer profile")
    return organizer


async def save_organizer(session: AsyncSession, user: User, data: OrganizerIn) -> Organizer:
    await _check_country(session, data.country_code)
    values = data.model_dump()
    organizer = await session.scalar(
        insert(Organizer)
        .values(id=uuid.uuid4(), user_id=user.id, **values)
        .on_conflict_do_update(index_elements=["user_id"], set_=values)
        .returning(Organizer)
        .execution_options(populate_existing=True)
    )
    await session.commit()
    return organizer


# --- Events of an organizer ---


async def _organizer_for_events(session: AsyncSession, user: User) -> Organizer:
    try:
        return await my_organizer(session, user)
    except NotFound as exc:
        raise Forbidden("Create your organizer profile first") from exc


async def _my_event(session: AsyncSession, user: User, event_id: uuid.UUID) -> Event:
    event = await session.scalar(
        select(Event)
        .join(Organizer, Organizer.id == Event.organizer_id)
        .where(Event.id == event_id, Organizer.user_id == user.id)
        .with_for_update(of=Event)
    )
    if event is None:
        raise NotFound("Event not found")
    return event


async def _to_out(session: AsyncSession, events: list[Event]) -> list[MyEventOut]:
    waiting: dict[uuid.UUID, list[str]] = {}
    rows = await session.execute(
        select(EventChange.event_id, EventChange.field).where(
            EventChange.event_id.in_([e.id for e in events]),
            EventChange.status == ChangeStatus.PENDING,
            EventChange.source_id.is_(None),
        )
    )
    for event_id, field in rows:
        waiting.setdefault(event_id, []).append(field)
    return [
        MyEventOut(
            **EventOut.model_validate(e).model_dump(),
            pending_changes=sorted(waiting.get(e.id, [])),
        )
        for e in events
    ]


async def list_my_events(
    session: AsyncSession, user: User, limit: int, offset: int
) -> list[MyEventOut]:
    events = await session.scalars(
        select(Event)
        .join(Organizer, Organizer.id == Event.organizer_id)
        .where(Organizer.user_id == user.id)
        .order_by(Event.created_at.desc(), Event.id)
        .limit(limit)
        .offset(offset)
    )
    return await _to_out(session, list(events))


async def _already_accepted(session: AsyncSession, organizer: Organizer) -> bool:
    """The first event of an organizer is checked by hand, the next ones appear at once."""
    accepted = select(Event.id).where(
        Event.organizer_id == organizer.id, Event.status.in_(PUBLIC_STATUSES)
    )
    return await session.scalar(accepted.limit(1)) is not None


async def submit_event(session: AsyncSession, user: User, data: EventSubmission) -> MyEventOut:
    organizer = await _organizer_for_events(session, user)
    await rate_limit.hit(session, "submit", str(user.id), 10)
    await _check_country(session, data.country_code)
    await _load_tags(session, data.tags)
    extracted = ExtractedEvent(
        key="",
        page_url="",
        organizer_name=organizer.name,
        organizer_url=organizer.website,
        organizer_logo_url=organizer.logo_url,
        **data.model_dump(),
    )
    await lock(session)
    certain, possible = await find_duplicate(session, extracted)
    duplicate = certain or possible
    publish = duplicate is None and await _already_accepted(session, organizer)
    event = await create_event(session, extracted, publish=publish, duplicate_of=duplicate)
    event.organizer_id, event.source_url = organizer.id, None
    await session.commit()
    await session.refresh(event, ["country", "tags"])
    return (await _to_out(session, [event]))[0]


async def edit_event(
    session: AsyncSession, user: User, event_id: uuid.UUID, data: EventEdit
) -> MyEventOut:
    """A pending record is edited directly. A published one goes back through moderation,
    field by field, and stays visible as it is in the meantime."""
    event = await _my_event(session, user, event_id)
    if event.status in (EventStatus.REJECTED, EventStatus.CANCELLED):
        raise Conflict("This event can no longer be edited")
    values = data.model_dump(exclude_unset=True)
    slugs = values.pop("tags", None)
    tags = None if slugs is None else await _load_tags(session, slugs)
    await _check_country(session, values.get("country_code"))
    merged = {c.key: getattr(event, c.key) for c in Event.__table__.columns} | values
    try:
        check_consistency(merged)
    except ValueError as exc:
        raise BadRequest(str(exc)) from exc
    if merged["format"] != EventFormat.ONLINE and not merged["country_code"]:
        raise BadRequest("Country is required unless the event is online")

    if event.status == EventStatus.PENDING:
        for field, value in values.items():
            setattr(event, field, value)
        if tags is not None:
            event.tags = tags
    else:
        as_json = data.model_dump(mode="json", exclude_unset=True)
        # The latest request replaces the previous one on the same fields.
        await session.execute(
            delete(EventChange).where(
                EventChange.event_id == event.id,
                EventChange.source_id.is_(None),
                EventChange.status == ChangeStatus.PENDING,
                EventChange.field.in_(as_json),
            )
        )
        current: dict[str, Any] = {f: getattr(event, f) for f in values}
        wanted: dict[str, Any] = dict(values)
        if tags is not None:
            current["tags"] = sorted(t.slug for t in event.tags)
            wanted["tags"] = as_json["tags"] = sorted(t.slug for t in tags)
        before = ExtractedEvent.model_construct(**current).model_dump(
            mode="json", include=set(current), warnings=False
        )
        for field, value in wanted.items():
            if value != current[field]:
                session.add(
                    EventChange(
                        event_id=event.id,
                        field=field,
                        old_value=before[field],
                        new_value=as_json[field],
                        status=ChangeStatus.PENDING,
                    )
                )
    await session.commit()
    await session.refresh(event, ["country", "tags"])
    return (await _to_out(session, [event]))[0]


async def cancel_event(session: AsyncSession, user: User, event_id: uuid.UUID) -> MyEventOut:
    """Takes effect right away: better to warn too early than too late."""
    event = await _my_event(session, user, event_id)
    if event.status not in (EventStatus.PUBLISHED, EventStatus.TO_CONFIRM):
        raise Conflict("Only a published event can be cancelled")
    session.add(
        EventChange(
            event_id=event.id,
            field="status",
            old_value=event.status,
            new_value=EventStatus.CANCELLED,
            status=ChangeStatus.APPLIED,
        )
    )
    event.status = EventStatus.CANCELLED
    await notify_followers(session, event, {"status"})
    await session.commit()
    return (await _to_out(session, [event]))[0]


async def withdraw_event(session: AsyncSession, user: User, event_id: uuid.UUID) -> None:
    event = await _my_event(session, user, event_id)
    if event.status not in (EventStatus.PENDING, EventStatus.REJECTED):
        raise Conflict("A published event can be cancelled, not deleted")
    await session.delete(event)
    await session.commit()
