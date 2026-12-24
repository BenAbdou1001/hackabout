from typing import Annotated
from zoneinfo import available_timezones

from pydantic import AfterValidator, BaseModel, Field, HttpUrl

from app.models.source import SourceKind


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
