"""Read events from a schema.org page or an .ics calendar. No network access."""

import html as html_entities
import json
import re
from collections.abc import Iterator
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any
from urllib.parse import urldefrag, urljoin, urlsplit
from zoneinfo import ZoneInfo

import pycountry
from icalendar import Calendar
from selectolax.lexbor import LexborHTMLParser

from app.dto.collect import ExtractedEvent
from app.models.event import EventFormat
from app.services.collect.classify import guess_tags, guess_type

LOCAL_COUNTRY_NAMES = {
    "algerie": "DZ", "algérie": "DZ", "الجزائر": "DZ", "maroc": "MA", "المغرب": "MA",
    "tunisie": "TN", "تونس": "TN", "égypte": "EG", "egypte": "EG", "sénégal": "SN",
    "cameroun": "CM", "royaume-uni": "GB", "états-unis": "US", "allemagne": "DE",
    "uk": "GB", "u.k.": "GB", "england": "GB", "scotland": "GB", "wales": "GB",
    "usa": "US", "u.s.a.": "US", "u.s.": "US", "turkey": "TR", "russia": "RU",
    "macedonia": "MK", "kosovo": "XK", "ivory coast": "CI", "palestine": "PS",
    "democratic republic of the congo": "CD", "la réunion": "RE", "trinidad": "TT",
    "tadjikistan": "TJ", "espagne": "ES", "italie": "IT", "belgique": "BE", "suisse": "CH",
    "pays-bas": "NL", "japon": "JP", "inde": "IN", "chine": "CN", "brésil": "BR",
}  # fmt: skip


def clean_text(value: Any) -> str | None:
    if not isinstance(value, str | int | float):
        return None
    text = html_entities.unescape(str(value))
    if "<" in text:
        text = LexborHTMLParser(text).text(separator=" ")
    text = re.sub(r"[ \t\xa0]+", " ", text.replace("\x00", ""))
    return re.sub(r"\s*\n\s*", "\n", text).strip() or None


def parse_datetime(value: Any, timezone: str) -> datetime | None:
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.strip())
        except ValueError:
            return None
    if isinstance(value, date) and not isinstance(value, datetime):
        value = datetime.combine(value, time())
    if not isinstance(value, datetime):
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=ZoneInfo(timezone))
    return value.astimezone(UTC)


def parse_country(value: Any) -> str | None:
    if isinstance(value, dict):
        value = value.get("name")
    name = clean_text(value)
    if not name:
        return None
    if local := LOCAL_COUNTRY_NAMES.get(name.lower()):
        return local
    try:
        return pycountry.countries.lookup(name).alpha_2
    except LookupError:
        return None


def _as_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else [] if value is None else [value]


def _first_dict(value: Any) -> dict[str, Any]:
    return next((v for v in _as_list(value) if isinstance(v, dict)), {})


def _first_url(value: Any, base: str) -> str | None:
    for item in _as_list(value):
        if isinstance(item, dict):
            item = item.get("url") or item.get("contentUrl")
        if isinstance(item, str) and item.strip():
            return urljoin(base, item.strip())
    return None


def _walk(node: Any) -> Iterator[dict[str, Any]]:
    """All Event objects, including those inside @graph or an ItemList."""
    if isinstance(node, list):
        for item in node:
            yield from _walk(item)
    elif isinstance(node, dict):
        types = [str(t).rsplit("/", 1)[-1] for t in _as_list(node.get("@type"))]
        if any(t.endswith("Event") or t == "Hackathon" for t in types) and node.get("name"):
            yield node
            return  # sub-events are the schedule, not separate events
        for key in ("@graph", "itemListElement", "item", "mainEntity", "event", "events"):
            yield from _walk(node.get(key))


def _parse_price(offers: Any) -> tuple[bool | None, Decimal | None, str | None]:
    prices: list[tuple[Decimal, str | None]] = []
    for offer in _as_list(offers):
        if not isinstance(offer, dict):
            continue
        raw = offer.get("price", offer.get("lowPrice"))
        try:
            price = Decimal(str(raw).replace(",", "."))
        except InvalidOperation:
            continue
        if not price.is_finite() or not 0 <= price < Decimal(10) ** 10:
            continue
        currency = str(offer.get("priceCurrency") or "").upper()
        prices.append((price, currency if re.fullmatch("[A-Z]{3}", currency) else None))
    if not prices:
        return None, None, None
    price, currency = min(prices, key=lambda p: p[0])
    if price == 0:
        # One free ticket among paid ones does not make the event free.
        return (True if all(p == 0 for p, _ in prices) else None), None, None
    return False, price, currency


def _parse_location(
    node: dict[str, Any],
) -> tuple[EventFormat | None, str | None, str | None, str | None]:
    places = [p for p in _as_list(node.get("location")) if isinstance(p, dict)]
    physical = next((p for p in places if p.get("@type") != "VirtualLocation"), {})
    virtual = any(p.get("@type") == "VirtualLocation" for p in places)
    mode = str(node.get("eventAttendanceMode") or "")
    if "Mixed" in mode or (virtual and physical):
        event_format = EventFormat.HYBRID
    elif "Online" in mode or virtual:
        event_format = EventFormat.ONLINE
    elif "Offline" in mode or physical:
        event_format = EventFormat.ONSITE
    else:
        event_format = None

    address = physical.get("address")
    country = city = None
    if isinstance(address, dict):
        country = parse_country(address.get("addressCountry"))
        city = clean_text(address.get("addressLocality"))
        address = address.get("streetAddress")
    venue = clean_text(physical.get("name")) or clean_text(address)
    return event_format, country, city, venue


def _american_time(start: Any) -> bool:
    """False only if the announced local time is impossible in the United States."""
    try:
        offset = datetime.fromisoformat(str(start)).utcoffset()
    except ValueError:
        return True
    return not offset or -10 <= offset.total_seconds() / 3600 <= -4


def events_from_html(html: str, page_url: str, timezone: str) -> list[ExtractedEvent]:
    nodes: list[dict[str, Any]] = []
    for script in LexborHTMLParser(html).css('script[type="application/ld+json"]'):
        try:
            nodes.extend(_walk(json.loads(script.text(), strict=False)))
        except (json.JSONDecodeError, RecursionError):
            continue

    events: dict[str, ExtractedEvent] = {}
    for node in nodes:
        title = clean_text(node.get("name"))
        if not title:
            continue
        url = _first_url(node.get("url"), page_url)
        if len(nodes) == 1:
            key = page_url
        else:
            key = url if url and url != page_url else f"{page_url}#{title.lower()}"
        description = clean_text(node.get("description"))
        event_format, country, city, venue = _parse_location(node)
        if country == "US" and not _american_time(node.get("startDate")):
            country = None  # default value of the GDG platform, seen for Amsterdam
        is_free, price, currency = _parse_price(node.get("offers"))
        if is_free is None and isinstance(node.get("isAccessibleForFree"), bool):
            is_free = node["isAccessibleForFree"]
        organizer = _first_dict(node.get("organizer"))
        language = node.get("inLanguage")
        events[key] = ExtractedEvent(
            key=key,
            page_url=url or page_url,
            title=title,
            description=description,
            type=guess_type(title, description),
            starts_at=parse_datetime(node.get("startDate"), timezone),
            ends_at=parse_datetime(node.get("endDate"), timezone),
            format=event_format,
            country_code=country,
            city=city,
            venue=venue,
            is_free=is_free,
            price=price,
            currency=currency,
            registration_url=_first_url(node.get("offers"), page_url) or url or page_url,
            language=language[:50] if isinstance(language, str) else None,
            organizer_name=clean_text(organizer.get("name")),
            organizer_url=_first_url(organizer.get("url"), page_url),
            organizer_logo_url=_first_url(organizer.get("logo"), page_url),
            image_url=_first_url(node.get("image"), page_url),
            cancelled="Cancelled" in str(node.get("eventStatus") or ""),
            tags=guess_tags(title, description),
        )
    return list(events.values())


def events_from_ics(content: str, page_url: str, timezone: str) -> list[ExtractedEvent]:
    events: dict[str, ExtractedEvent] = {}
    for item in Calendar.from_ical(content).walk("VEVENT"):
        title = clean_text(str(item.get("summary", "")))
        uid = str(item.get("uid", ""))
        if not title or not uid:
            continue
        description = clean_text(str(item.get("description", "")))
        url = _first_url(str(item.get("url", "")), page_url)
        start, end = item.get("dtstart"), item.get("dtend")
        last = end.dt if end else None
        if start and last and not isinstance(last, datetime) and last > start.dt:
            last -= timedelta(days=1)  # a calendar gives the day after the last one
        events[uid] = ExtractedEvent(
            key=uid,
            page_url=url or page_url,
            title=title,
            description=description,
            type=guess_type(title, description),
            starts_at=parse_datetime(start.dt, timezone) if start else None,
            ends_at=parse_datetime(last, timezone),
            venue=clean_text(str(item.get("location", ""))),
            registration_url=url,
            cancelled=str(item.get("status", "")).upper() == "CANCELLED",
            tags=guess_tags(title, description),
        )
    return list(events.values())


def links_from_html(html: str, page_url: str, contains: str, limit: int) -> list[str]:
    """Links of the same site containing `contains`, in page order, without duplicates."""
    host = urlsplit(page_url).netloc
    links: dict[str, None] = {}
    for anchor in LexborHTMLParser(html).css("a[href]"):
        url = urldefrag(urljoin(page_url, anchor.attributes.get("href") or "")).url
        if contains in url and urlsplit(url).netloc == host and url != page_url:
            links[url] = None
    return list(links)[:limit]
