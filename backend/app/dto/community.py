import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Any

from pydantic import (
    AwareDatetime,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    HttpUrl,
    StringConstraints,
    TypeAdapter,
    model_validator,
)

from app.dto.event import EventOut
from app.models.community import NotificationType, ReportReason
from app.models.event import EventFormat, EventLevel, EventType

_http_url = TypeAdapter(HttpUrl)


def _web_link(value: Any) -> Any:
    return value if value is None else str(_http_url.validate_python(value))


WebLink = Annotated[str, BeforeValidator(_web_link), Field(max_length=2000)]
Country = Annotated[str, Field(pattern="^[A-Z]{2}$")]


def _text(max_length: int, min_length: int = 1):
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


class OrganizerIn(BaseModel):
    name: Annotated[str, _text(200)]
    description: Annotated[str, _text(5000)] | None = None
    logo_url: WebLink | None = None
    website: WebLink | None = None
    country_code: Country | None = None


class OrganizerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    description: str | None
    logo_url: str | None
    website: str | None
    country_code: str | None


class EventFields(BaseModel):
    """Champs qu'un organisateur peut remplir. Le nom du club vient de son profil."""

    description: Annotated[str, _text(20_000)] | None = None
    ends_at: AwareDatetime | None = None
    registration_deadline: AwareDatetime | None = None
    format: EventFormat | None = None
    country_code: Country | None = None
    city: Annotated[str, _text(120)] | None = None
    venue: Annotated[str, _text(300)] | None = None
    is_free: bool | None = None
    price: Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)] | None = None
    currency: Annotated[str, Field(pattern="^[A-Z]{3}$")] | None = None
    price_includes: Annotated[str, _text(2000)] | None = None
    registration_url: WebLink | None = None
    team_min: Annotated[int, Field(ge=1, le=100)] | None = None
    team_max: Annotated[int, Field(ge=1, le=100)] | None = None
    capacity: Annotated[int, Field(ge=1, le=1_000_000)] | None = None
    eligibility: Annotated[str, _text(1000)] | None = None
    open_to_all: bool | None = None
    level: EventLevel | None = None
    language: Annotated[str, _text(50)] | None = None
    prizes: Annotated[str, _text(5000)] | None = None
    sponsors: Annotated[str, _text(5000)] | None = None
    image_url: WebLink | None = None


class EventSubmission(EventFields):
    title: Annotated[str, _text(300, 3)]
    type: EventType
    starts_at: AwareDatetime
    tags: Annotated[list[str], Field(max_length=10)] = []

    @model_validator(mode="after")
    def check(self) -> "EventSubmission":
        check_consistency(self.model_dump())
        if self.format != EventFormat.ONLINE and not self.country_code:
            raise ValueError("Country is required unless the event is online")
        return self


class EventEdit(EventFields):
    title: Annotated[str, _text(300, 3)] = ""
    type: EventType = EventType.OTHER
    starts_at: AwareDatetime | None = None
    tags: Annotated[list[str], Field(max_length=10)] = []

    @model_validator(mode="after")
    def keep_a_date(self) -> "EventEdit":
        if "starts_at" in self.model_fields_set and self.starts_at is None:
            raise ValueError("The start date cannot be removed")
        return self


def check_consistency(values: dict[str, Any]) -> None:
    start, end = values.get("starts_at"), values.get("ends_at")
    deadline = values.get("registration_deadline")
    if start and end and end < start:
        raise ValueError("The event ends before it starts")
    if deadline and (end or start) and deadline > (end or start):
        raise ValueError("Registration closes after the event ends")
    if values.get("is_free") and values.get("price"):
        raise ValueError("A free event cannot have a price")
    low, high = values.get("team_min"), values.get("team_max")
    if low and high and low > high:
        raise ValueError("Minimum team size is larger than the maximum")


class MyEventOut(EventOut):
    pending_changes: list[str]


class NotificationEvent(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    title: str
    starts_at: datetime | None


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    type: NotificationType
    fields: list[str]
    event: NotificationEvent
    read_at: datetime | None
    created_at: datetime


class NotificationPage(BaseModel):
    items: list[NotificationOut]
    unread: int


class ReportIn(BaseModel):
    reason: ReportReason
    message: Annotated[str, _text(1000)] | None = None
