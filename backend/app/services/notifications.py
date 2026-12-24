import uuid
from datetime import UTC, datetime

from sqlalchemy import func, literal, select, update
from sqlalchemy.dialects.postgresql import JSONB, insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.dto.community import NotificationOut, NotificationPage
from app.exceptions import NotFound
from app.models import Bookmark, Event, EventStatus, Notification, NotificationType, Organizer
from app.models.event import PUBLIC_STATUSES

# Les champs qui changent la venue de quelqu'un. Une description corrigee ne merite pas d'alerte.
IMPORTANT = {
    "starts_at", "ends_at", "registration_deadline", "format", "country_code", "city", "venue",
    "is_free", "price", "registration_url",
}  # fmt: skip
BY_STATUS = {
    EventStatus.CANCELLED: NotificationType.EVENT_CANCELLED,
    EventStatus.TO_CONFIRM: NotificationType.EVENT_TO_CONFIRM,
    EventStatus.PUBLISHED: NotificationType.EVENT_CONFIRMED,
}


async def notify_followers(session: AsyncSession, event: Event, fields: set[str]) -> None:
    """Previent, une seule fois par lot de changements, ceux qui ont l'event en favori."""
    if event.status not in PUBLIC_STATUSES:
        return
    end = event.ends_at or event.starts_at
    if end is not None and end < datetime.now(UTC):
        return
    if "status" in fields:
        type_, changed = BY_STATUS[event.status], []
    elif changed := sorted(fields & IMPORTANT):
        type_ = NotificationType.EVENT_CHANGED
    else:
        return
    await session.flush()
    await session.execute(
        insert(Notification).from_select(
            ["id", "user_id", "event_id", "type", "fields"],
            select(
                func.gen_random_uuid(),
                Bookmark.user_id,
                Bookmark.event_id,
                literal(type_.value),
                literal(changed, JSONB),
            ).where(Bookmark.event_id == event.id),
        )
    )


async def notify_organizer(
    session: AsyncSession, event: Event, type_: NotificationType, fields: list[str] | None = None
) -> None:
    if event.organizer_id is None:
        return
    organizer = await session.get(Organizer, event.organizer_id)
    if organizer is not None:
        session.add(
            Notification(
                user_id=organizer.user_id, event_id=event.id, type=type_, fields=fields or []
            )
        )


async def inbox(
    session: AsyncSession, user_id: uuid.UUID, limit: int, offset: int
) -> NotificationPage:
    rows = await session.scalars(
        select(Notification)
        .where(Notification.user_id == user_id)
        .order_by(Notification.created_at.desc(), Notification.id)
        .limit(limit)
        .offset(offset)
    )
    unread = await session.scalar(
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == user_id, Notification.read_at.is_(None))
    )
    return NotificationPage(
        items=[NotificationOut.model_validate(n) for n in rows], unread=unread or 0
    )


async def mark_read(
    session: AsyncSession, user_id: uuid.UUID, notification_id: uuid.UUID | None = None
) -> None:
    """Une notification, ou toutes si aucun identifiant n'est donne."""
    query = update(Notification).where(Notification.user_id == user_id)
    if notification_id:
        query = query.where(Notification.id == notification_id)
    else:
        query = query.where(Notification.read_at.is_(None))
    result = await session.execute(query.values(read_at=datetime.now(UTC)))
    if notification_id and result.rowcount == 0:
        raise NotFound()
    await session.commit()
