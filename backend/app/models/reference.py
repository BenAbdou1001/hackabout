from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class Country(Base):
    __tablename__ = "countries"

    code: Mapped[str] = mapped_column(String(2), primary_key=True)  # ISO 3166-1 alpha-2
    name: Mapped[str] = mapped_column(String(100))  # in English, like the site
    name_fr: Mapped[str] = mapped_column(String(100))
    region: Mapped[str] = mapped_column(String(20), index=True)
    subregion: Mapped[str] = mapped_column(String(30))


class Tag(Base):
    __tablename__ = "tags"

    slug: Mapped[str] = mapped_column(String(50), primary_key=True)
    name: Mapped[str] = mapped_column(String(50))
