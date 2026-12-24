from decimal import Decimal

from pydantic import AwareDatetime, BaseModel, field_validator

from app.models.event import EventFormat, EventLevel, EventType


class ExtractedEvent(BaseModel):
    """Ce qu'une source dit d'un evenement. None = non precise."""

    key: str
    page_url: str
    title: str
    description: str | None = None
    type: EventType = EventType.OTHER
    starts_at: AwareDatetime | None = None
    ends_at: AwareDatetime | None = None
    registration_deadline: AwareDatetime | None = None
    format: EventFormat | None = None
    country_code: str | None = None
    city: str | None = None
    venue: str | None = None
    is_free: bool | None = None
    price: Decimal | None = None
    currency: str | None = None
    price_includes: str | None = None
    registration_url: str | None = None
    team_min: int | None = None
    team_max: int | None = None
    capacity: int | None = None
    level: EventLevel | None = None
    language: str | None = None
    eligibility: str | None = None
    open_to_all: bool | None = None
    prizes: str | None = None
    sponsors: str | None = None
    organizer_name: str | None = None
    organizer_url: str | None = None
    organizer_logo_url: str | None = None
    image_url: str | None = None
    ai_fields: list[str] | None = None  # remplis par un modele
    cancelled: bool = False
    tags: list[str] = []
    doubts: list[str] = []  # points a verifier, signales par le modele

    @field_validator(
        "registration_url", "organizer_url", "organizer_logo_url", "image_url", mode="after"
    )
    @classmethod
    def only_web_links(cls, value: str | None) -> str | None:
        # Ces liens sont affiches aux utilisateurs : jamais de javascript: ou data:.
        return value if value and value.lower().startswith(("http://", "https://")) else None

    @field_validator("title", "city", "venue", "organizer_name", mode="after")
    @classmethod
    def fit_column(cls, value: str | None, info) -> str | None:
        limits = {"title": 300, "city": 120, "venue": 300, "organizer_name": 200}
        return value[: limits[info.field_name]] if value else value
