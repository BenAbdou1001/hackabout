import uuid
from typing import Annotated

from fastapi import APIRouter, Query

from app.deps.deps import SessionDep
from app.dto.event import EventFilters, EventOut, EventPage
from app.services import events as service

router = APIRouter(prefix="/events", tags=["events"])


@router.get("")
async def list_events(session: SessionDep, filters: Annotated[EventFilters, Query()]) -> EventPage:
    return await service.list_events(session, filters)


@router.get("/{event_id}")
async def get_event(session: SessionDep, event_id: uuid.UUID) -> EventOut:
    return await service.get_event(session, event_id)
