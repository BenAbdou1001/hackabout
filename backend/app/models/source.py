import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import ForeignKey, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.event import Event


class SourceKind(StrEnum):
    WEB = "web"  # page with schema.org data
    ICS = "ics"  # calendar
    DZEVENT = "dzevent"  # official DZ Event API
    OPENDATA = "opendata"  # worldwide database under a free license
    SITEMAP = "sitemap"  # sitemap organized by month
    PAGE = "page"  # official site of a yearly event, read by a model
    INSTAGRAM = "instagram"  # official Meta API, posters read by a model


class Source(TimestampMixin, Base):
    """A watched site. The worker visits it once next_check_at has passed."""

    __tablename__ = "sources"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(200))
    url: Mapped[str] = mapped_column(Text, unique=True)
    kind: Mapped[SourceKind] = mapped_column(String(10), default=SourceKind.WEB)
    # For a listing page: only follow the links containing this text.
    follow_links: Mapped[str | None] = mapped_column(String(200))
    country_code: Mapped[str | None] = mapped_column(ForeignKey("countries.code"))
    organizer_name: Mapped[str | None] = mapped_column(String(200))
    timezone: Mapped[str] = mapped_column(String(50), default="Africa/Algiers")
    # A trusted source publishes without moderation.
    is_trusted: Mapped[bool] = mapped_column(default=False)
    is_active: Mapped[bool] = mapped_column(default=True)

    etag: Mapped[str | None] = mapped_column(Text)
    last_modified: Mapped[str | None] = mapped_column(Text)
    interval_hours: Mapped[int] = mapped_column(default=24)
    next_check_at: Mapped[datetime | None] = mapped_column(index=True)
    last_checked_at: Mapped[datetime | None]
    last_event_count: Mapped[int] = mapped_column(default=0)
    consecutive_failures: Mapped[int] = mapped_column(default=0)
    last_error: Mapped[str | None] = mapped_column(Text)


class EventLink(TimestampMixin, Base):
    """An event as a source describes it. Several sources can point to the same record."""

    __tablename__ = "event_links"
    __table_args__ = (UniqueConstraint("source_id", "key"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), index=True
    )
    source_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sources.id", ondelete="CASCADE"))
    key: Mapped[str] = mapped_column(Text)  # stable id at the source
    page_url: Mapped[str] = mapped_column(Text)
    # Last version read: we compare with this one, not with the record,
    # so that a manual correction is not overwritten.
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB)
    missing_count: Mapped[int] = mapped_column(default=0)

    event: Mapped[Event] = relationship(lazy="joined")


class SeenPost(Base):
    """Post already read by the model, event or not: we never pay twice for a reading."""

    __tablename__ = "seen_posts"

    source_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("sources.id", ondelete="CASCADE"), primary_key=True
    )
    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class ChangeStatus(StrEnum):
    APPLIED = "applied"
    PENDING = "pending"
    REJECTED = "rejected"


class EventChange(Base, TimestampMixin):
    """History of detected changes, applied or waiting for moderation."""

    __tablename__ = "event_changes"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), index=True
    )
    source_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("sources.id", ondelete="SET NULL")
    )
    field: Mapped[str] = mapped_column(String(50))
    old_value: Mapped[Any | None] = mapped_column(JSONB(none_as_null=True))
    new_value: Mapped[Any | None] = mapped_column(JSONB(none_as_null=True))
    status: Mapped[ChangeStatus] = mapped_column(String(10), index=True)
