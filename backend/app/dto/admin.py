import uuid
from datetime import datetime
from typing import Annotated, Any
from zoneinfo import available_timezones

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, HttpUrl

from app.dto.event import EventOut
from app.models.source import ChangeStatus, SourceKind


def _known_timezone(value: str) -> str:
    if value not in available_timezones():
        raise ValueError("Fuseau horaire inconnu")
    return value


Timezone = Annotated[str, AfterValidator(_known_timezone)]
CountryCode = Annotated[str, Field(pattern="^[A-Z]{2}$")]


class SourceIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    url: HttpUrl
    kind: SourceKind = SourceKind.WEB
    follow_links: str | None = Field(None, min_length=1, max_length=200)
    country_code: CountryCode | None = None
    organizer_name: str | None = Field(None, max_length=200)
    timezone: Timezone = "Africa/Algiers"
    is_trusted: bool = False


class SourcePatch(BaseModel):
    name: str = Field("", min_length=1, max_length=200)
    follow_links: str | None = Field(None, min_length=1, max_length=200)
    country_code: CountryCode | None = None
    organizer_name: str | None = Field(None, max_length=200)
    timezone: Timezone = ""
    is_trusted: bool = False
    is_active: bool = True


class SourceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    url: str
    kind: SourceKind
    follow_links: str | None
    country_code: str | None
    organizer_name: str | None
    timezone: str
    is_trusted: bool
    is_active: bool
    interval_hours: int
    next_check_at: datetime | None
    last_checked_at: datetime | None
    last_event_count: int
    consecutive_failures: int
    last_error: str | None


class AdminEventOut(EventOut):
    possible_duplicate_of: uuid.UUID | None


class ChangeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    event_id: uuid.UUID
    source_id: uuid.UUID | None
    field: str
    old_value: Any
    new_value: Any
    status: ChangeStatus
    created_at: datetime
