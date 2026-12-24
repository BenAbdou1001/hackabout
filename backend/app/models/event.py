import re
import unicodedata
import uuid
from datetime import datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import Column, ForeignKey, Index, Numeric, String, Table, Text, event
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.reference import Country, Tag


class EventType(StrEnum):
    HACKATHON = "hackathon"
    CONFERENCE = "conference"
    MEETUP = "meetup"
    WORKSHOP = "workshop"
    CTF = "ctf"
    BOOTCAMP = "bootcamp"
    STARTUP_WEEKEND = "startup_weekend"
    OTHER = "other"


class EventStatus(StrEnum):
    PENDING = "pending"
    PUBLISHED = "published"
    REJECTED = "rejected"
    # La page d'origine a disparu : on ne conclut jamais seul a une annulation.
    TO_CONFIRM = "to_confirm"
    CANCELLED = "cancelled"


PUBLIC_STATUSES = (EventStatus.PUBLISHED, EventStatus.TO_CONFIRM, EventStatus.CANCELLED)


class EventFormat(StrEnum):
    ONSITE = "onsite"
    ONLINE = "online"
    HYBRID = "hybrid"


class EventLevel(StrEnum):
    BEGINNER = "beginner"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"
    ALL = "all"


event_tags = Table(
    "event_tags",
    Base.metadata,
    Column("event_id", ForeignKey("events.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_slug", ForeignKey("tags.slug", ondelete="CASCADE"), primary_key=True),
)


class Event(TimestampMixin, Base):
    """Fiche d'un evenement. Un champ a None veut dire "non precise" : on n'invente rien."""

    __tablename__ = "events"
    __table_args__ = (
        Index("ix_events_country_status_start", "country_code", "status", "starts_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    # Adresse lisible, fixee a la creation : un lien partage reste valable si le titre change.
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(300))
    description: Mapped[str | None] = mapped_column(Text)
    type: Mapped[EventType] = mapped_column(String(20), default=EventType.OTHER)
    status: Mapped[EventStatus] = mapped_column(String(20), default=EventStatus.PENDING, index=True)
    is_featured: Mapped[bool] = mapped_column(default=False)

    starts_at: Mapped[datetime | None]
    ends_at: Mapped[datetime | None]
    registration_deadline: Mapped[datetime | None]

    format: Mapped[EventFormat | None] = mapped_column(String(10))
    country_code: Mapped[str | None] = mapped_column(ForeignKey("countries.code"))
    city: Mapped[str | None] = mapped_column(String(120))
    venue: Mapped[str | None] = mapped_column(String(300))

    is_free: Mapped[bool | None]
    price: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    currency: Mapped[str | None] = mapped_column(String(3))
    price_includes: Mapped[str | None] = mapped_column(Text)

    registration_url: Mapped[str | None] = mapped_column(Text)
    team_min: Mapped[int | None]
    team_max: Mapped[int | None]
    capacity: Mapped[int | None]
    level: Mapped[EventLevel | None] = mapped_column(String(15))
    language: Mapped[str | None] = mapped_column(String(50))
    # Qui peut participer, avec les mots de l'organisateur.
    eligibility: Mapped[str | None] = mapped_column(Text)
    open_to_all: Mapped[bool | None]
    prizes: Mapped[str | None] = mapped_column(Text)
    sponsors: Mapped[str | None] = mapped_column(Text)

    organizer_name: Mapped[str | None] = mapped_column(String(200))
    organizer_url: Mapped[str | None] = mapped_column(Text)
    organizer_logo_url: Mapped[str | None] = mapped_column(Text)
    image_url: Mapped[str | None] = mapped_column(Text)
    source_url: Mapped[str | None] = mapped_column(Text)

    # Champs completes par un modele depuis le site officiel : a afficher comme "a verifier".
    ai_fields: Mapped[list[str] | None] = mapped_column(JSONB(none_as_null=True))
    details_checked_at: Mapped[datetime | None]

    # Compte qui gere la fiche, si elle a ete soumise par un organisateur.
    organizer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("organizers.id", ondelete="SET NULL"), index=True
    )
    # Rempli quand la fiche ressemble a une autre sans certitude : a trancher en moderation.
    possible_duplicate_of: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("events.id", ondelete="SET NULL")
    )

    tags: Mapped[list[Tag]] = relationship(secondary=event_tags, lazy="selectin")
    country: Mapped[Country | None] = relationship(lazy="selectin")


def make_slug(title: str, id_: uuid.UUID) -> str:
    text = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode().lower()
    # La fin de l'identifiant evite que deux "DevFest 2027" aient la meme adresse.
    return f"{re.sub(r'[^a-z0-9]+', '-', text)[:80].strip('-') or 'event'}-{id_.hex[-6:]}"


@event.listens_for(Event, "before_insert")
def _set_slug(_mapper, _connection, target: Event) -> None:
    target.id = target.id or uuid.uuid4()
    target.slug = target.slug or make_slug(target.title, target.id)
