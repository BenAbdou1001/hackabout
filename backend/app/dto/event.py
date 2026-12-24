import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from app.models.event import EventFormat, EventLevel, EventStatus, EventType


class TagOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    slug: str
    name: str


class CountryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    name: str
    region: str
    subregion: str


class CountryWithCount(CountryOut):
    upcoming_events: int
    new_events: int  # ajoutes depuis 48 h : point qui pulse sur la carte


class CountryStats(CountryWithCount):
    by_type: dict[EventType, int]


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    title: str
    description: str | None
    type: EventType
    status: EventStatus
    is_featured: bool
    starts_at: datetime | None
    ends_at: datetime | None
    registration_deadline: datetime | None
    format: EventFormat | None
    country: CountryOut | None
    city: str | None
    venue: str | None
    is_free: bool | None
    price: Decimal | None
    currency: str | None
    price_includes: str | None
    registration_url: str | None
    team_min: int | None
    team_max: int | None
    capacity: int | None
    level: EventLevel | None
    language: str | None
    eligibility: str | None
    open_to_all: bool | None
    prizes: str | None
    sponsors: str | None
    organizer_id: uuid.UUID | None
    organizer_name: str | None
    organizer_url: str | None
    organizer_logo_url: str | None
    image_url: str | None
    source_url: str | None
    ai_fields: list[str] | None
    tags: list[TagOut]


class EventPage(BaseModel):
    items: list[EventOut]
    total: int
    page: int
    page_size: int


class EventFilters(BaseModel):
    country: str | None = Field(None, pattern="^[A-Za-z]{2}$")
    region: str | None = Field(None, max_length=20)
    type: EventType | None = None
    format: EventFormat | None = None
    is_free: bool | None = None
    open_to_all: bool | None = None
    level: EventLevel | None = None
    tags: list[str] = []
    q: str | None = Field(None, max_length=100)
    date_from: AwareDatetime | None = None
    date_to: AwareDatetime | None = None
    featured: bool | None = None
    organizer: uuid.UUID | None = None
    include_past: bool = False
    page: int = Field(1, ge=1, le=10_000)
    page_size: int = Field(20, ge=1, le=100)
