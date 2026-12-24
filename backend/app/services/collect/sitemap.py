"""Sitemap organized by month (GDG, CNCF): every event of a platform, worldwide.

A page is only read again if the site says it changed.
"""

import hashlib
import html
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime
from urllib.parse import urlsplit

from app.dto.collect import ExtractedEvent
from app.logger import logger
from app.services.collect.extract import events_from_html
from app.services.collect.fetcher import Fetcher, FetchError

PAGES_PER_VISIT = 200
MONTHS_AHEAD = 12
MONTH = re.compile(r"events-(\d{4})-(\d{2})\.xml$")
ENTRY = re.compile(r"<loc>\s*(.*?)\s*</loc>(?:\s*<lastmod>\s*(.*?)\s*</lastmod>)?", re.S)


@dataclass
class Reading:
    events: list[ExtractedEvent] = field(default_factory=list)
    read_keys: set[str] = field(default_factory=set)
    listed: set[str] = field(default_factory=set)  # every address still in the sitemap
    more: bool = False


async def _entries(url: str, fetcher: Fetcher) -> list[tuple[str, str]]:
    page = await fetcher.get(url)
    if page.gone:
        return []
    host = urlsplit(page.url).hostname
    found = [(html.unescape(loc), date) for loc, date in ENTRY.findall(page.text)]
    return [(loc, date) for loc, date in found if urlsplit(loc).hostname == host]


def _version(url: str, modified: str, today: str) -> str:
    # A page changed today may change again: it will be read once more tomorrow.
    suffix = "|in progress" if modified[:10] >= today else ""
    return hashlib.sha256(f"{url}|{modified}{suffix}".encode()).hexdigest()


async def read_pages(url: str, timezone: str, seen: set[str], fetcher: Fetcher) -> Reading:
    now = datetime.now(UTC)
    current = now.year * 12 + now.month
    months: dict[int, str] = {}
    for loc, _ in await _entries(url, fetcher):
        if match := MONTH.search(loc):
            months[int(match[1]) * 12 + int(match[2]) - current] = loc
    if not months:
        raise FetchError("No month of events in this sitemap")

    result = Reading()
    waiting: dict[str, str] = {}
    # Current month last: most of it is already over, and the rest was read before.
    for offset in (*range(1, MONTHS_AHEAD + 1), 0, -1):
        if offset not in months:
            continue
        for page_url, modified in await _entries(months[offset], fetcher):
            result.listed.add(page_url)
            version = _version(page_url, modified, now.date().isoformat())
            if offset >= 0 and version not in seen:
                waiting.setdefault(page_url, version)

    result.more = len(waiting) > PAGES_PER_VISIT
    for page_url, version in list(waiting.items())[:PAGES_PER_VISIT]:
        try:
            page = await fetcher.get(page_url)
        except FetchError as exc:
            logger.warning("Page skipped: %s", exc)
            continue
        result.read_keys.add(version)
        if page.gone:
            result.listed.discard(page_url)
            continue
        found = events_from_html(page.text, page.url, timezone)
        if len(found) == 1:
            found[0].key = page_url
            result.events.append(found[0])
    return result
