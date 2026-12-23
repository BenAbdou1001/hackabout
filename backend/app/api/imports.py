from typing import Annotated

from fastapi import APIRouter, Depends, Form, UploadFile
from pydantic import BaseModel, HttpUrl

from app.deps.deps import SessionDep, require_admin
from app.dto.admin import AdminEventOut
from app.exceptions import FileTooLarge
from app.services import imports as service

# Reserve aux admins tant qu'il n'y a pas de comptes : chaque lecture coute de l'argent.
router = APIRouter(prefix="/admin/import", tags=["import"], dependencies=[Depends(require_admin)])

MAX_IMAGE = 5 * 1024 * 1024


class LinkIn(BaseModel):
    url: HttpUrl


class ImportOut(BaseModel):
    event: AdminEventOut
    doubts: list[str]


@router.post("/poster", status_code=201)
async def import_poster(
    session: SessionDep,
    image: UploadFile,
    caption: Annotated[str | None, Form(max_length=5000)] = None,
    source_url: Annotated[HttpUrl | None, Form()] = None,
) -> ImportOut:
    data = await image.read(MAX_IMAGE + 1)
    if len(data) > MAX_IMAGE:
        raise FileTooLarge("Image de 5 Mo maximum")
    event, doubts = await service.import_poster(
        session, data, caption, str(source_url) if source_url else None
    )
    return ImportOut(event=AdminEventOut.model_validate(event), doubts=doubts)


@router.post("/link", status_code=201)
async def import_link(session: SessionDep, data: LinkIn) -> ImportOut:
    event, doubts = await service.import_link(session, str(data.url))
    return ImportOut(event=AdminEventOut.model_validate(event), doubts=doubts)
