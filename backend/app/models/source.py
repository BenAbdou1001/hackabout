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
    WEB = "web"  # page contenant des donnees schema.org
    ICS = "ics"  # calendrier
    DZEVENT = "dzevent"  # API officielle de DZ Event
    OPENDATA = "opendata"  # base mondiale sous licence libre
    SITEMAP = "sitemap"  # plan de site classe par mois
    PAGE = "page"  # site officiel d'un event annuel, lu par un modele
    INSTAGRAM = "instagram"  # API officielle de Meta, affiches lues par un modele


class Source(TimestampMixin, Base):
    """Un site surveille. Le worker le visite quand next_check_at est passe."""

    __tablename__ = "sources"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(200))
    url: Mapped[str] = mapped_column(Text, unique=True)
    kind: Mapped[SourceKind] = mapped_column(String(10), default=SourceKind.WEB)
    # Pour une page de liste : ne suivre que les liens contenant ce texte.
    follow_links: Mapped[str | None] = mapped_column(String(200))
    country_code: Mapped[str | None] = mapped_column(ForeignKey("countries.code"))
    organizer_name: Mapped[str | None] = mapped_column(String(200))
    timezone: Mapped[str] = mapped_column(String(50), default="Africa/Algiers")
    # Une source fiable publie sans moderation.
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
    """Un evenement tel qu'une source le decrit. Plusieurs sources peuvent pointer la meme fiche."""

    __tablename__ = "event_links"
    __table_args__ = (UniqueConstraint("source_id", "key"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), index=True
    )
    source_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("sources.id", ondelete="CASCADE"))
    key: Mapped[str] = mapped_column(Text)  # identifiant stable chez la source
    page_url: Mapped[str] = mapped_column(Text)
    # Derniere version lue : c'est a elle qu'on compare, pas a la fiche,
    # pour ne pas ecraser une correction faite a la main.
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB)
    missing_count: Mapped[int] = mapped_column(default=0)

    event: Mapped[Event] = relationship(lazy="joined")


class SeenPost(Base):
    """Publication deja lue par le modele, event ou non : on ne paie pas deux fois la lecture."""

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
    """Historique des changements detectes, appliques ou en attente de moderation."""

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
