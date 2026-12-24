from typing import Annotated

from fastapi import APIRouter, Query

from app.deps.deps import SessionDep
from app.dto.event import EventFilters, EventOut, EventPage
from app.services import events as service

router = APIRouter(prefix="/events", tags=["events"])


@router.get("")
async def list_events(session: SessionDep, filters: Annotated[EventFilters, Query()]) -> EventPage:
    return await service.list_events(session, filters)


@router.get("/{ref}")
async def get_event(session: SessionDep, ref: str) -> EventOut:
    """`ref` : identifiant ou adresse lisible (slug)."""
    return await service.get_event(session, ref)
