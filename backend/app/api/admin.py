import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.deps.deps import SessionDep, require_admin
from app.dto.admin import AdminEventOut, ChangeOut, SourceIn, SourceOut, SourcePatch
from app.models import ChangeStatus, EventStatus
from app.services import admin as service

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])

Limit = Annotated[int, Query(ge=1, le=200)]


@router.get("/sources")
async def list_sources(session: SessionDep) -> list[SourceOut]:
    return [SourceOut.model_validate(s) for s in await service.list_sources(session)]


@router.post("/sources", status_code=201)
async def create_source(session: SessionDep, data: SourceIn) -> SourceOut:
    return SourceOut.model_validate(await service.create_source(session, data))


@router.patch("/sources/{source_id}")
async def update_source(session: SessionDep, source_id: uuid.UUID, data: SourcePatch) -> SourceOut:
    return SourceOut.model_validate(await service.update_source(session, source_id, data))


@router.post("/sources/{source_id}/check", status_code=202)
async def check_source(session: SessionDep, source_id: uuid.UUID) -> SourceOut:
    return SourceOut.model_validate(await service.check_now(session, source_id))


@router.get("/events")
async def list_events(
    session: SessionDep,
    status: EventStatus = EventStatus.PENDING,
    limit: Limit = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[AdminEventOut]:
    events = await service.list_events(session, status, limit, offset)
    return [AdminEventOut.model_validate(e) for e in events]


@router.post("/events/{event_id}/approve")
async def approve_event(session: SessionDep, event_id: uuid.UUID) -> AdminEventOut:
    return AdminEventOut.model_validate(await service.moderate_event(session, event_id, True))


@router.post("/events/{event_id}/reject")
async def reject_event(session: SessionDep, event_id: uuid.UUID) -> AdminEventOut:
    return AdminEventOut.model_validate(await service.moderate_event(session, event_id, False))


@router.post("/events/{event_id}/merge-into/{target_id}")
async def merge_event(
    session: SessionDep, event_id: uuid.UUID, target_id: uuid.UUID
) -> AdminEventOut:
    return AdminEventOut.model_validate(await service.merge_event(session, event_id, target_id))


@router.get("/changes")
async def list_changes(
    session: SessionDep,
    status: ChangeStatus = ChangeStatus.PENDING,
    event_id: uuid.UUID | None = None,
    limit: Limit = 50,
) -> list[ChangeOut]:
    changes = await service.list_changes(session, status, event_id, limit)
    return [ChangeOut.model_validate(c) for c in changes]


@router.post("/changes/{change_id}/approve")
async def approve_change(session: SessionDep, change_id: uuid.UUID) -> ChangeOut:
    return ChangeOut.model_validate(await service.moderate_change(session, change_id, True))


@router.post("/changes/{change_id}/reject")
async def reject_change(session: SessionDep, change_id: uuid.UUID) -> ChangeOut:
    return ChangeOut.model_validate(await service.moderate_change(session, change_id, False))
