"""Plan de site classe par mois (GDG, CNCF) : tous les events d'une plateforme, dans le monde.

Chaque page n'est relue que si le site dit l'avoir modifiee.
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
    listed: set[str] = field(default_factory=set)  # toutes les adresses encore au plan du site
    more: bool = False


async def _entries(url: str, fetcher: Fetcher) -> list[tuple[str, str]]:
    page = await fetcher.get(url)
    if page.gone:
        return []
    host = urlsplit(page.url).hostname
    found = [(html.unescape(loc), date) for loc, date in ENTRY.findall(page.text)]
    return [(loc, date) for loc, date in found if urlsplit(loc).hostname == host]


def _version(url: str, modified: str, today: str) -> str:
    # Une page modifiee aujourd'hui peut l'etre encore : elle sera relue une fois demain.
    suffix = "|en cours" if modified[:10] >= today else ""
    return hashlib.sha256(f"{url}|{modified}{suffix}".encode()).hexdigest()


async def read_pages(url: str, timezone: str, seen: set[str], fetcher: Fetcher) -> Reading:
    now = datetime.now(UTC)
    current = now.year * 12 + now.month
    months: dict[int, str] = {}
    for loc, _ in await _entries(url, fetcher):
        if match := MONTH.search(loc):
            months[int(match[1]) * 12 + int(match[2]) - current] = loc
    if not months:
        raise FetchError("Aucun mois d'events dans ce plan de site")

    result = Reading()
    waiting: dict[str, str] = {}
    # Le mois en cours en dernier : l'essentiel a deja eu lieu, et le reste a ete lu avant.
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
            logger.warning("Page ignoree : %s", exc)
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
