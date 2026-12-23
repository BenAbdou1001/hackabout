from fastapi import APIRouter

from app.deps.deps import SessionDep
from app.dto.event import CountryWithCount, TagOut
from app.repositories import events as repo
from app.services import events as service

router = APIRouter(tags=["reference"])


@router.get("/countries")
async def list_countries(session: SessionDep) -> list[CountryWithCount]:
    return await service.list_countries(session)


@router.get("/tags")
async def list_tags(session: SessionDep) -> list[TagOut]:
    return [TagOut.model_validate(t) for t in await repo.list_tags(session)]
