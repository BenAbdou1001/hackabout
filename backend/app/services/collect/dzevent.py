"""API officielle de DZ Event (https://www.dzevent.com/developers/api), avec une cle gratuite."""

import json
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit

from app.config import settings
from app.dto.collect import ExtractedEvent
from app.models.event import EventFormat
from app.services.collect.classify import guess_tags, guess_type
from app.services.collect.extract import clean_text, parse_datetime
from app.services.collect.fetcher import Fetcher, FetchError, NotReady

API_URL = "https://www.dzevent.com/api/v1/events"
MAX_PAGES = 5  # 500 events par visite, sous la limite de 25 requetes par minute
FORMATS = {
    "physical": EventFormat.ONSITE,
    "in-person": EventFormat.ONSITE,
    "online": EventFormat.ONLINE,
    "hybrid": EventFormat.HYBRID,
}


def _dict(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def parse_event(item: dict[str, Any], timezone: str) -> ExtractedEvent | None:
    title, url = clean_text(item.get("title")), item.get("url")
    # Un event reporte n'a plus de date sure : absent de la liste, il passera "a confirmer".
    if not title or not isinstance(url, str) or item.get("scheduleStatus") == "postponed":
        return None
    description = clean_text(item.get("description"))
    website = item.get("website")
    return ExtractedEvent(
        key=str(item.get("id") or url),
        page_url=url,
        title=title,
        description=description,
        type=guess_type(title, description),
        starts_at=parse_datetime(item.get("startsAt"), timezone),
        ends_at=parse_datetime(item.get("endsAt"), timezone),
        format=FORMATS.get(str(item.get("format"))),
        city=clean_text(_dict(_dict(item.get("wilaya")).get("names")).get("fr")),
        venue=clean_text(item.get("venueName")),
        registration_url=website if isinstance(website, str) and website else url,
        image_url=_dict(item.get("cover")).get("url"),
        cancelled=item.get("scheduleStatus") == "cancelled",
        tags=guess_tags(title, description),
    )


async def fetch_events(source_url: str, timezone: str, fetcher: Fetcher) -> list[ExtractedEvent]:
    if not settings.DZEVENT_API_KEY:
        raise NotReady("DZEVENT_API_KEY manquante dans .env")
    # Seuls les filtres viennent de la source : la cle ne part jamais vers un autre site.
    filters = dict(parse_qsl(urlsplit(source_url).query))
    headers = {"Authorization": f"Bearer {settings.DZEVENT_API_KEY}"}
    events: list[ExtractedEvent] = []
    for number in range(1, MAX_PAGES + 1):
        query = urlencode(filters | {"page": number, "limit": 100})
        body = await fetcher.get_api(f"{API_URL}?{query}", headers)
        try:
            data = json.loads(body)
            items, more = data["data"], data["pagination"]["hasNextPage"]
            events += [e for item in items if (e := parse_event(item, timezone))]
        except (ValueError, KeyError, TypeError, AttributeError) as exc:
            raise FetchError("Reponse inattendue de l'API DZ Event") from exc
        if not more:
            break
    return events
