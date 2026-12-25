"""Worldwide event databases published under a free license (MIT).

- developers.events: https://github.com/scraly/developers-conferences-agenda
- confs.tech: https://github.com/tech-conferences/conference-data
- Hack Club: https://github.com/hackclub/hackathons-backend
"""

import json
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlsplit

from app.dto.collect import ExtractedEvent
from app.exceptions import BadRequest
from app.models.event import EventFormat, EventType
from app.services.collect import hackathons
from app.services.collect.classify import guess_tags, guess_type
from app.services.collect.extract import clean_text, parse_country, parse_datetime
from app.services.collect.fetcher import Fetcher, FetchError

CONFS_FOLDER = "https://api.github.com/repos/tech-conferences/conference-data/contents/conferences"
CONFS_FILES = "https://raw.githubusercontent.com/tech-conferences/conference-data/"


def _event(name: Any, url: Any, words: str = "", **fields: Any) -> ExtractedEvent | None:
    title = clean_text(name)
    if not title or not isinstance(url, str) or not url.startswith(("http://", "https://")):
        return None
    kind = guess_type(title, None)
    return ExtractedEvent(
        # Several editions share the same address: the name tells them apart.
        key=f"{url}#{title.lower()}",
        page_url=url,
        registration_url=url,
        title=title,
        tags=guess_tags(title, words),
        **{"type": EventType.CONFERENCE if kind == EventType.OTHER else kind} | fields,
    )


def _format(online: bool, onsite: bool) -> EventFormat | None:
    if online and onsite:
        return EventFormat.HYBRID
    return EventFormat.ONLINE if online else EventFormat.ONSITE if onsite else None


async def _json(url: str, fetcher: Fetcher) -> Any:
    page = await fetcher.get(url)
    if page.gone:
        raise FetchError(f"File not found: {url}")
    return json.loads(page.text)


async def _developers_events(url: str, fetcher: Fetcher) -> list[ExtractedEvent | None]:
    events = []
    for item in await _json(url, fetcher):
        status = str(item.get("status") or "").lower()
        if status.startswith(("postponed", "delayed")) or not item.get("date"):
            continue
        days = [datetime.fromtimestamp(ms / 1000, UTC) for ms in item["date"]]
        place = str(item.get("location") or "")
        online = "online" in place.lower() or status == "virtualized"
        onsite = place.lower() not in ("", "online") and status != "virtualized"
        tags = [t for t in item.get("tags") or [] if isinstance(t, dict)]
        languages = [t["value"].capitalize() for t in tags if t.get("key") == "language"]
        events.append(
            _event(
                item.get("name"),
                item.get("hyperlink"),
                " ".join(str(t.get("value")) for t in tags),
                starts_at=min(days),
                ends_at=max(days),
                format=_format(online, onsite),
                country_code=parse_country(item.get("country")) if onsite else None,
                city=clean_text(item.get("city")) if onsite else None,
                language=", ".join(languages)[:50] or None,
                cancelled=status.startswith("cancel"),
            )
        )
    return events


async def _confs_tech(url: str, fetcher: Fetcher) -> list[ExtractedEvent | None]:
    events = []
    year = datetime.now(UTC).year
    for folder in (year, year + 1):
        listing = await fetcher.get(f"{CONFS_FOLDER}/{folder}")
        if listing.gone:
            continue  # the following year is not open yet
        for file in json.loads(listing.text):
            link = str(file.get("download_url") or "")
            if not (link.startswith(CONFS_FILES) and link.endswith(".json")):
                continue
            topic = file["name"].removesuffix(".json")
            for item in await _json(link, fetcher):
                online, onsite = item.get("online") is True, bool(item.get("city"))
                events.append(
                    _event(
                        item.get("name"),
                        item.get("url"),
                        topic,
                        starts_at=parse_datetime(item.get("startDate"), "UTC"),
                        ends_at=parse_datetime(item.get("endDate"), "UTC"),
                        format=_format(online, onsite),
                        country_code=parse_country(item.get("country")),
                        city=clean_text(item.get("city")),
                        language=clean_text(item.get("locales")),
                    )
                )
    return events


async def _hack_club(url: str, fetcher: Fetcher) -> list[ExtractedEvent | None]:
    return [
        _event(
            item.get("name"),
            item.get("website"),
            type=EventType.HACKATHON,
            starts_at=parse_datetime(item.get("start"), "UTC"),
            ends_at=parse_datetime(item.get("end"), "UTC"),
            format=EventFormat.HYBRID
            if item.get("hybrid")
            else _format(bool(item.get("virtual")), not item.get("virtual")),
            country_code=parse_country(item.get("countryCode") or item.get("country")),
            city=clean_text(item.get("city")),
            image_url=item.get("banner") or item.get("logo"),
            # The site only lists high school hackathons.
            eligibility="High school students",
            open_to_all=False,
        )
        for item in await _json(url, fetcher)
    ]


READERS: dict[str, Callable[[str, Fetcher], Awaitable[list[ExtractedEvent | None]]]] = {
    "developers.events": _developers_events,
    "github.com": _confs_tech,
    "hackathons.hackclub.com": _hack_club,
}


def check_url(url: str) -> None:
    if urlsplit(url).hostname not in READERS and not hackathons.handles(url):
        raise BadRequest(f"Known open databases: {', '.join((*READERS, *hackathons.HOSTS))}")


async def fetch_events(source_url: str, fetcher: Fetcher) -> list[ExtractedEvent]:
    check_url(source_url)
    reader = READERS[urlsplit(source_url).hostname or ""]
    try:
        found = await reader(source_url, fetcher)
    except (ValueError, KeyError, TypeError, AttributeError) as exc:
        raise FetchError(f"Unexpected data on {source_url}") from exc
    # A conference listed under two topics is still a single event.
    events: dict[str, ExtractedEvent] = {}
    for event in filter(None, found):
        first = events.setdefault(event.key, event)
        first.tags = sorted({*first.tags, *event.tags})
    return list(events.values())
