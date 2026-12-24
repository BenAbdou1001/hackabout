import uuid
from typing import Annotated

from fastapi import APIRouter, Query

from app.deps.deps import CurrentUser, SessionDep
from app.dto.community import (
    EventEdit,
    EventSubmission,
    MyEventOut,
    NotificationPage,
    OrganizerIn,
    OrganizerOut,
    ReportIn,
)
from app.dto.event import EventOut
from app.services import community as service
from app.services import notifications

public_router = APIRouter(tags=["organizers"])
router = APIRouter(prefix="/me", tags=["me"])

Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0, le=100_000)]


@public_router.get("/organizers/{organizer_id}")
async def get_organizer(session: SessionDep, organizer_id: uuid.UUID) -> OrganizerOut:
    return OrganizerOut.model_validate(await service.get_organizer(session, organizer_id))


@public_router.post("/events/{event_id}/report", status_code=204, tags=["events"])
async def report_event(
    session: SessionDep, user: CurrentUser, event_id: uuid.UUID, data: ReportIn
) -> None:
    await service.report_event(session, user, event_id, data)


@router.get("/bookmarks")
async def list_bookmarks(
    session: SessionDep, user: CurrentUser, limit: Limit = 50, offset: Offset = 0
) -> list[EventOut]:
    events = await service.list_bookmarks(session, user, limit, offset)
    return [EventOut.model_validate(e) for e in events]


@router.put("/bookmarks/{event_id}", status_code=204)
async def add_bookmark(session: SessionDep, user: CurrentUser, event_id: uuid.UUID) -> None:
    await service.add_bookmark(session, user, event_id)


@router.delete("/bookmarks/{event_id}", status_code=204)
async def remove_bookmark(session: SessionDep, user: CurrentUser, event_id: uuid.UUID) -> None:
    await service.remove_bookmark(session, user, event_id)


@router.get("/notifications")
async def list_notifications(
    session: SessionDep, user: CurrentUser, limit: Limit = 30, offset: Offset = 0
) -> NotificationPage:
    return await notifications.inbox(session, user.id, limit, offset)


@router.post("/notifications/read", status_code=204)
async def read_all(session: SessionDep, user: CurrentUser) -> None:
    await notifications.mark_read(session, user.id)


@router.post("/notifications/{notification_id}/read", status_code=204)
async def read_one(session: SessionDep, user: CurrentUser, notification_id: uuid.UUID) -> None:
    await notifications.mark_read(session, user.id, notification_id)


@router.get("/organizer")
async def my_organizer(session: SessionDep, user: CurrentUser) -> OrganizerOut:
    return OrganizerOut.model_validate(await service.my_organizer(session, user))


@router.put("/organizer")
async def save_organizer(session: SessionDep, user: CurrentUser, data: OrganizerIn) -> OrganizerOut:
    return OrganizerOut.model_validate(await service.save_organizer(session, user, data))


@router.get("/events")
async def list_my_events(
    session: SessionDep, user: CurrentUser, limit: Limit = 50, offset: Offset = 0
) -> list[MyEventOut]:
    return await service.list_my_events(session, user, limit, offset)


@router.post("/events", status_code=201)
async def submit_event(session: SessionDep, user: CurrentUser, data: EventSubmission) -> MyEventOut:
    return await service.submit_event(session, user, data)


@router.patch("/events/{event_id}")
async def edit_event(
    session: SessionDep, user: CurrentUser, event_id: uuid.UUID, data: EventEdit
) -> MyEventOut:
    return await service.edit_event(session, user, event_id, data)


@router.post("/events/{event_id}/cancel")
async def cancel_event(session: SessionDep, user: CurrentUser, event_id: uuid.UUID) -> MyEventOut:
    return await service.cancel_event(session, user, event_id)


@router.delete("/events/{event_id}", status_code=204)
async def withdraw_event(session: SessionDep, user: CurrentUser, event_id: uuid.UUID) -> None:
    await service.withdraw_event(session, user, event_id)
