"""Lists of hackathons: a page per event, only read again when the list says it changed.

- Unstop (India and beyond): public API, opened to robots by its robots.txt
- FindHackathons (United States and Canada): student hackathons, confirmed dates only
- Opendata.ch (Switzerland): schema.org pages
- Hackathons UK: student hackathons of the United Kingdom
- Yat's List (worldwide): reuse allowed with its name and a link to its page
- OpenHackathons (worldwide): https://github.com/iamaanahmad/OpenHackathons, MIT license
- hackathon.be (Belgium): the calendar it offers for subscription
"""

import hashlib
import json
import re
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from typing import Any
from urllib.parse import urljoin, urlsplit
from zoneinfo import ZoneInfo

from selectolax.lexbor import LexborHTMLParser

from app.dto.collect import ExtractedEvent
from app.logger import logger
from app.models.event import EventFormat, EventType
from app.services.collect.classify import guess_tags, guess_type
from app.services.collect.extract import (
    clean_text,
    events_from_html,
    events_from_ics,
    parse_country,
    parse_datetime,
)
from app.services.collect.fetcher import Fetcher, FetchError
from app.services.collect.places import locate, mentioned_country, state_country
from app.services.collect.site import is_closed
from app.services.collect.sitemap import ENTRY, PAGES_PER_VISIT, Reading

UNSTOP = "https://unstop.com/api/public"
UNSTOP_PAGES = 20
INDIA = ZoneInfo("Asia/Kolkata")
MAX_DESCRIPTION = 1500
# Nobody hacks on site for more than a week: such dates describe the whole contest.
LONGEST_ON_SITE = timedelta(days=8)

MONTHS = {
    name: number
    for number, name in enumerate(
        "jan feb mar apr may jun jul aug sep oct nov dec".split(), start=1
    )
}
MONTH = r"(Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)[a-z]*"


def _type(title: str) -> EventType:
    """Everything in these lists is a hackathon, unless its name says otherwise."""
    kind = guess_type(title, None)
    return kind if kind in (EventType.CTF, EventType.STARTUP_WEEKEND) else EventType.HACKATHON


def _short(text: str | None) -> str | None:
    if not text or len(text) <= MAX_DESCRIPTION:
        return text
    cut = text[:MAX_DESCRIPTION]
    end = max(cut.rfind(". "), cut.rfind("\n"))
    return cut[: end + 1].strip() if end > MAX_DESCRIPTION // 2 else cut.rstrip() + "…"


# --- Unstop

NOT_HACKATHON = re.compile(r"\b(test|quiz|treasure hunt|mock|exam|assessment)\b", re.I)
# Unstop also files coding contests, robot races and trading games under "hackathons".
SAYS_HACKATHON = re.compile(
    r"hack(?!er(rank|earth))|(?<!py)(?<!mara)thon\b|𝐓𝐇𝐎𝐍|"
    r"build sprint|game jam|innovation challenge",
    re.I,
)
# Steps before the event itself.
BEFORE = re.compile(
    r"regist|application|screening|shortlist|webinar|masterclass|announce|result|orientation", re.I
)
REMOTE = re.compile(r"\bonline\b|\boniine\b|virtual|ppt|submi|\bidea|qualif|prelim|resume", re.I)
ON_SITE = re.compile(r"offline|on-?\s?(site|campus)|\d+\s*-?\s*(hour|hr)|final|hackathon", re.I)
WRITTEN_DATE = re.compile(
    rf"\bdates?\b[^\n]{{0,25}}?\b(\d{{1,2}})(?:st|nd|rd|th)?"
    rf"(?:\s*(?:-|–|&|and|to)\s*(\d{{1,2}})(?:st|nd|rd|th)?)?\s+(?:of\s+)?{MONTH},?\s+(20\d\d)",
    re.I,
)

FREE = re.compile(
    r"\b(no|free|zero) (registration|entry|participation|of cost|to (join|enter|participate))|"
    r"(registration|entry|participation)( fees?)?\s*(is|:|-|–)?\s*(completely )?(free|nil)\b",
    re.I,
)

Dates = tuple[datetime | None, datetime | None]


def _written_dates(text: str) -> Dates:
    """ "Date: 21st January 2027" in the description: the day only."""
    found = {m.groups() for m in WRITTEN_DATE.finditer(text)}
    if len(found) != 1:
        return None, None
    first, last, month, year = found.pop()
    try:
        days = [
            datetime(int(year), MONTHS[month[:3].lower()], int(day), tzinfo=UTC)
            for day in (first, last or first)
        ]
    except ValueError:
        return None, None
    return days[0], days[1]


def _unstop_dates(item: dict[str, Any], online: bool, text: str) -> Dates:
    """The dates of the page are those of the registration: the rounds give the real ones."""
    rounds: list[tuple[str, datetime, datetime]] = []
    for step in item.get("rounds") or []:
        for detail in (step.get("details") or [])[:1]:
            start = parse_datetime(detail.get("start_date"), "Asia/Kolkata")
            end = parse_datetime(detail.get("end_date"), "Asia/Kolkata")
            if start and end and start <= end:
                rounds.append((str(detail.get("title") or ""), start, end))
    if online:
        real = [r for r in rounds if not BEFORE.search(r[0])]
        if real:
            return min(r[1] for r in real), max(r[2] for r in real)
    else:
        real = [
            r
            for r in rounds
            if r[2] - r[1] <= LONGEST_ON_SITE
            and not BEFORE.search(r[0])
            and (ON_SITE.search(r[0]) or not REMOTE.search(r[0]))
            and not re.search(r"\bonline\b", r[0], re.I)
        ]
        if real:
            return max(real, key=lambda r: r[1])[1:]
    if (written := _written_dates(text))[0]:
        return written
    festival = item.get("festival") or {}
    start = parse_datetime(festival.get("start_date"), "Asia/Kolkata")
    end = parse_datetime(festival.get("end_date"), "Asia/Kolkata")
    if start and end and timedelta() <= end - start <= LONGEST_ON_SITE:
        return start, end
    return None, None


def _whole_days(starts_at: datetime | None, ends_at: datetime | None, online: bool) -> Dates:
    """Midnight in India is still the day before in UTC: keep the day, without a time.
    An online event has no country, hence no time zone to show its time in."""
    if not starts_at or not ends_at or starts_at.time() == ends_at.time() == time():
        return starts_at, ends_at
    first, last = starts_at.astimezone(INDIA), ends_at.astimezone(INDIA)
    if not online and (first.hour or first.minute):
        return starts_at, ends_at
    return datetime.combine(first, time(), UTC), datetime.combine(last, time(), UTC)


def _unstop_prizes(item: dict[str, Any]) -> str | None:
    lines = []
    for prize in item.get("prizes") or []:
        rank, cash = clean_text(prize.get("rank")), prize.get("cash")
        if rank and isinstance(cash, int | float) and cash > 0:
            lines.append(f"{rank}: {cash:,.0f} {prize.get('currencyCode') or ''}".strip())
    return "\n".join(lines[:8]) or None


async def _unstop_list(url: str, fetcher: Fetcher) -> dict[str, str]:
    found: dict[str, str] = {}
    for number in range(1, UNSTOP_PAGES + 1):
        page = await fetcher.get(f"{url}&page={number}")
        data = json.loads(page.text)["data"]
        for item in data["data"]:
            if not NOT_HACKATHON.search(str(item.get("title"))):
                found[f"{UNSTOP}/competition/{int(item['id'])}"] = str(item.get("updated_at"))
        if number >= data["last_page"]:
            break
    return found


def _unstop_type(title: str, details: str) -> EventType:
    if (kind := _type(title)) != EventType.HACKATHON or SAYS_HACKATHON.search(title):
        return kind
    if re.search(r"\bctf\b|capture.the.flag", details, re.I):
        return EventType.CTF
    return EventType.HACKATHON if SAYS_HACKATHON.search(details) else EventType.OTHER


def _unstop_event(url: str, text: str) -> ExtractedEvent | None:
    item = json.loads(text)["data"]["competition"]
    title, page_url = clean_text(item.get("title")), item.get("seo_url")
    if not title or not str(page_url).startswith("https://unstop.com/"):
        return None
    details = clean_text(item.get("details")) or ""
    online = item.get("region") == "online"
    starts_at, ends_at = _whole_days(*_unstop_dates(item, online, details), online)
    needs = item.get("regnRequirements") or {}
    place = item.get("address_with_country_logo") or {}
    who = [
        name
        for f in item.get("filters") or []
        if f.get("type") == "eligible" and (name := clean_text(f.get("name")))
    ]
    free = not item.get("paid") and FREE.search(details)
    return ExtractedEvent(
        key=url,
        page_url=page_url,
        registration_url=page_url,
        title=title,
        description=_short(details),
        type=_unstop_type(title, details),
        starts_at=starts_at,
        ends_at=ends_at,
        registration_deadline=parse_datetime(needs.get("end_regn_dt"), "Asia/Kolkata"),
        # Hybrid there means a first round online, then a final on site.
        format=EventFormat.ONLINE
        if online
        else EventFormat(item["region"])
        if item.get("region") == "hybrid"
        else EventFormat.ONSITE,
        country_code=None if online else parse_country(place.get("country")),
        city=None if online else clean_text(place.get("city")),
        venue=None if online else clean_text(place.get("address")),
        is_free=True if free else None,
        team_min=needs.get("min_team_size") or None,
        team_max=needs.get("max_team_size") or None,
        eligibility=", ".join(who) or None,
        prizes=_unstop_prizes(item),
        organizer_name=clean_text((item.get("organisation") or {}).get("name")),
        image_url=(item.get("banner") or {}).get("image_url"),
        tags=guess_tags(title, details),
    )


# --- FindHackathons

RUNS = re.compile(rf"\bruns {MONTH} (\d{{1,2}})(?:\s*[–-]\s*(?:{MONTH} )?(\d{{1,2}}))?, (20\d\d)\.")
CLOSES = re.compile(rf"Applications are open until {MONTH} (\d{{1,2}})(?:, (20\d\d))?")


async def _find_list(url: str, fetcher: Fetcher) -> dict[str, str]:
    page = await fetcher.get(url)
    return {
        loc: modified
        for loc, modified in ENTRY.findall(page.text)
        if re.fullmatch(r"https://findhackathons\.com/hackathons/(?!open$)[\w-]+", loc)
    }


def _find_event(url: str, text: str) -> ExtractedEvent | None:
    tree = LexborHTMLParser(text)
    links = [a.attributes.get("href") or "" for a in tree.css("a[href]")]
    heading = tree.css_first("h1")
    for node in tree.css("script, style"):
        node.decompose()
    body = " ".join(tree.body.text(separator=" ").split()) if tree.body else ""
    title = clean_text(heading.text()) if heading else None
    runs = RUNS.search(body)
    # Expected dates are a guess from last year: wait for the real ones.
    if not title or not runs or "Dates shown are estimated" in body:
        return None
    month, day, last_month, last_day, year = runs.groups()
    first = datetime(int(year), MONTHS[month[:3].lower()], int(day), tzinfo=UTC)
    last = datetime(
        int(year), MONTHS[(last_month or month)[:3].lower()], int(last_day or day), tzinfo=UTC
    )
    deadline = None
    if closes := CLOSES.search(body):
        deadline = datetime(
            int(closes[3] or year), MONTHS[closes[1][:3].lower()], int(closes[2]), tzinfo=UTC
        )
        if deadline > first:
            deadline = deadline.replace(year=deadline.year - 1)
    host, city, state = None, None, None
    if where := re.search(r"([^·]{2,80}) · ([^·]{2,60}?)(?:, ([A-Z]{2}))? · ([\w.-]+\.\w+)", body):
        host, city, state = clean_text(where[1]), clean_text(where[2]), where[3]
        site = where[4].lower()
        links = [u for u in links if (urlsplit(u).hostname or "").removeprefix("www.") == site]
    if host and title in host:
        host = clean_text(host.rsplit(title, 1)[1])
    online = city == "Online"
    if online:
        city = None
    about = re.search(
        rf"{re.escape(title)}(?: 20\d\d)? is .*?(?= {re.escape(title)} 20\d\d runs)", body
    )
    prizes = re.search(r"(\$[\d.,]+[KM]?\+?) in prizes", body)
    return ExtractedEvent(
        key=url,
        page_url=url,
        registration_url=next((u for u in links if u.startswith("http")), None) or url,
        title=f"{title} {year}" if not re.search(r"20\d\d|\d\d$", title) else title,
        description=_short(about[0]) if about else None,
        type=_type(title),
        starts_at=first,
        ends_at=last,
        registration_deadline=deadline,
        format=EventFormat.ONLINE if online else EventFormat.ONSITE,
        # The state is sometimes missing; Canadian pages always give the province.
        country_code=None if online else state_country(state or "") or "US",
        city=city,
        venue=host,
        is_free=True if "It is free to attend" in body else None,
        prizes=prizes[0] if prizes else None,
        organizer_name=host,
        tags=guess_tags(title, about[0] if about else None),
    )


# --- Opendata.ch


async def _swiss_list(url: str, fetcher: Fetcher) -> dict[str, str]:
    page = await fetcher.get(url)
    # Nothing says when a page changed: read each one again every week.
    week = "{}-{}".format(*datetime.now(UTC).isocalendar()[:2])
    links = {
        urljoin(page.url, a.attributes.get("href") or "")
        for a in LexborHTMLParser(page.text).css("a[href]")
    }
    host = urlsplit(url).hostname
    return {
        link: week
        for link in sorted(links)
        if urlsplit(link).hostname == host
        and re.fullmatch(r"/hackathons/[\w-]+/", urlsplit(link).path)
    }


def _swiss_event(url: str, text: str) -> ExtractedEvent | None:
    found = events_from_html(text, url, "Europe/Zurich")
    if len(found) != 1:
        return None
    event = found[0]
    event.key, event.type = url, _type(event.title)
    if event.format != EventFormat.ONLINE:
        event.country_code = event.country_code or "CH"
    return event


# --- Yat's List

# Read directly above, or their terms refuse reuse, even through someone else's list.
SKIPPED_SITES = re.compile(
    r"(^|\.)(unstop|devpost|devfolio|luma|lu|mlh|herox|zindi|taikai|dorahacks|hackerearth|"
    r"hackathonradar|eventornado|agorize|hackathon|hackquest|devnovate|tinyfish)\.\w+$"
)
SKIPPED_SOURCES = {
    "unstop", "devpost", "hackathonradar", "luma", "herox", "devfolio", "mlh", "zindi",
    "dorahacks",
}  # fmt: skip
YAT_FORMATS = {
    "线上": EventFormat.ONLINE, "线下": EventFormat.ONSITE, "线上+线下": EventFormat.HYBRID,
}  # fmt: skip
YAT_REGIONS = {"北美": ("US", "CA", "MX"), "中国": ("CN", "HK", "TW", "MO")}


CHINESE = re.compile(r"[\u4e00-\u9fff]")
NOT_CODE = re.compile(r"\b(films?|movies?|dramas?|awards|short videos?|photo\w*|pitch)\b", re.I)


def _site_country(host: str) -> str | None:
    """The address of the site is safer than the region given by the list."""
    end = host.rsplit(".", 1)[-1]
    if end in ("edu", "uk"):
        return "US" if end == "edu" else "GB"
    # .io, .ai, .co, .me... are used everywhere.
    if len(end) != 2 or end in ("io", "ai", "co", "me", "tv", "cc", "gg", "so", "to", "vc", "eu"):
        return None
    return parse_country(end.upper())


def _english(value: Any) -> str | None:
    """Some of the English texts are still partly in Chinese."""
    text = CHINESE.split(clean_text(value) or "", maxsplit=1)[0].strip(" -–:(（·")
    return text if len(text) > 5 else None


def _yat_event(item: dict[str, Any]) -> ExtractedEvent | None:
    title = _english(item.get("title_en")) or clean_text(item.get("title"))
    # "BoilerMake XIV (Purdue University student hackathon, West Lafayette, 36 hours)"
    title = re.sub(r"(?<=\S)\s*\([^()]{15,}\)$", "", title or "")
    url, link = str(item.get("url") or ""), str(item.get("link") or "").split("?")[0]
    host = (urlsplit(url).hostname or "").lower()
    if (
        not title
        or not host
        or not link.startswith("https://yatslist.com/")
        or is_closed(url)
        or NOT_CODE.search(title)
        or SKIPPED_SITES.search(host)
        or str(item.get("source") or "").lower() in SKIPPED_SOURCES
    ):
        return None
    kind = YAT_FORMATS.get(str(item.get("format")))
    starts_at = parse_datetime(item.get("start"), "UTC")
    ends_at = parse_datetime(item.get("end"), "UTC")
    deadline = parse_datetime(item.get("deadline"), "UTC")
    summary = clean_text(item.get("summary_en"))
    country = city = None
    if kind != EventFormat.ONLINE:
        place, region = str(item.get("city") or ""), YAT_REGIONS.get(str(item.get("region")), ())
        if re.match("cambridge|剑桥", place, re.I):
            # Never the one in Ontario, although it is larger than the one of the MIT.
            region = ("GB",) if item.get("region") == "欧洲" else ("US",)
        country, city = locate(place, region, _site_country(host))
        country = country or mentioned_country(f"{title}. {summary}")
    if kind == EventFormat.ONSITE:
        too_long = starts_at and ends_at and ends_at - starts_at > LONGEST_ON_SITE
        # Registration still open long after the "start": it is when it opened.
        opened = starts_at and deadline and not ends_at and deadline - starts_at > timedelta(days=2)
        if too_long or opened:
            starts_at = ends_at = None
    elif ends_at is None and starts_at and deadline and deadline > starts_at:
        ends_at = deadline  # an online contest is open until its last day to submit
    return ExtractedEvent(
        key=link,
        page_url=link,
        registration_url=url,
        title=title,
        description=_short(summary),
        type=_type(title),
        starts_at=starts_at,
        ends_at=ends_at,
        registration_deadline=deadline,
        format=kind,
        country_code=country,
        city=city,
        prizes=_english(item.get("prize_en")),
        tags=guess_tags(title, f"{summary} {' '.join(map(str, item.get('topics') or []))}"),
    )


# --- Hackathons UK

UK_DATE = re.compile(rf"(\d{{1,2}}) {MONTH} (20\d\d)")


def _uk_events(url: str, text: str) -> list[ExtractedEvent]:
    events = []
    for card in LexborHTMLParser(text).css("[data-event-card]"):
        heading, link = card.css_first("h4"), card.css_first("a[href]")
        title = clean_text(heading.text()) if heading else None
        site = (link.attributes.get("href") or "") if link else ""
        lines = [t for s in card.css("span") if (t := clean_text(s.text()))]
        dates = next((UK_DATE.findall(t) for t in lines if UK_DATE.search(t)), [])
        if not title or not dates or not site.startswith("http"):
            continue
        days = [datetime(int(y), MONTHS[m[:3].lower()], int(d), tzinfo=UTC) for d, m, y in dates]
        online = "Online" in lines or "Virtual" in lines
        place = lines[-1] if not UK_DATE.search(lines[-1]) else ""
        # "Aston University, Birmingham", "University of Bristol", "King's College London"
        town = re.sub(r"\b(\w+'s|University|College|of)\b", "", place.rsplit(",", 1)[-1])
        country, city = locate(town, ("GB", "IE"))
        events.append(
            ExtractedEvent(
                key=f"{url}#{title.lower()} {days[0].year}",
                page_url=url,
                registration_url=site,
                title=title,
                type=_type(title),
                starts_at=days[0],
                ends_at=days[-1],
                format=EventFormat.ONLINE if online else EventFormat.ONSITE,
                country_code=None if online else country or "GB",
                city=None if online else city,
                venue=None if online else clean_text(place.split(",")[0]),
                tags=guess_tags(title, None),
            )
        )
    return events


# --- OpenHackathons


def _open_event(item: dict[str, Any]) -> ExtractedEvent | None:
    title, url = clean_text(item.get("name")), str(item.get("official_url") or "")
    host = (urlsplit(url).hostname or "").lower()
    if (
        not title
        or not url.startswith("https://")
        or item.get("verification_status") != "verified"
        or is_closed(url)
        or SKIPPED_SITES.search(host)
    ):
        return None
    mode = str(item.get("mode"))
    kind = {"offline": EventFormat.ONSITE, "hybrid": EventFormat.HYBRID}.get(
        mode, EventFormat.ONLINE if mode == "online" else None
    )
    online = kind == EventFormat.ONLINE
    summary, prize = clean_text(item.get("description")), item.get("prize") or {}
    return ExtractedEvent(
        key=f"openhackathons:{item['id']}",
        page_url=url,
        registration_url=url,
        title=title,
        description=_short(summary),
        type=_type(title),
        starts_at=parse_datetime(item.get("start_date"), "UTC"),
        ends_at=parse_datetime(item.get("end_date"), "UTC"),
        registration_deadline=parse_datetime(item.get("deadline"), "UTC"),
        format=kind,
        country_code=None if online else parse_country(item.get("country")),
        city=None if online else clean_text(item.get("city")),
        is_free=True if item.get("fee") == "Free" else None,
        eligibility=clean_text(item.get("eligibility")),
        prizes=clean_text(prize.get("label")),
        organizer_name=clean_text(item.get("organizer")),
        tags=guess_tags(title, f"{summary} {' '.join(map(str, item.get('technologies') or []))}"),
    )


# --- hackathon.be


def _belgian_events(url: str, text: str) -> list[ExtractedEvent]:
    events = events_from_ics(text, url, "UTC")  # whole days
    for event in events:
        place = event.venue or ""
        event.type = _type(event.title)
        if place.lower() == "online":
            event.format, event.venue = EventFormat.ONLINE, None
            continue
        # "Het Bos, Ankerrui 5-7, Antwerp"
        event.format, event.country_code = EventFormat.ONSITE, "BE"
        event.city = locate(place.rsplit(",", 1)[-1], ("BE",), "BE")[1]
        event.venue = clean_text(place.split(",")[0]) if "," in place else None
    return events


# ---


def _items(events: Iterable[ExtractedEvent | None]) -> list[ExtractedEvent]:
    return [event for event in events if event]


# Everything in a single file or page.
SINGLE_PAGES: dict[str, Callable[[str, str], list[ExtractedEvent]]] = {
    "yatslist.com": lambda _, text: _items(map(_yat_event, json.loads(text)["hackathons"])),
    "www.hackathons.org.uk": _uk_events,
    "raw.githubusercontent.com": lambda _, text: _items(map(_open_event, json.loads(text))),
    "hackathon.be": _belgian_events,
}


@dataclass
class Listing:
    list_pages: Callable[[str, Fetcher], Awaitable[dict[str, str]]]
    read_page: Callable[[str, str], ExtractedEvent | None]


LISTINGS = {
    "unstop.com": Listing(_unstop_list, _unstop_event),
    "findhackathons.com": Listing(_find_list, _find_event),
    "opendata.ch": Listing(_swiss_list, _swiss_event),
}
HOSTS = (*LISTINGS, *SINGLE_PAGES)
BAD_DATA = (ValueError, KeyError, TypeError, AttributeError)


def handles(url: str) -> bool:
    return urlsplit(url).hostname in HOSTS


async def read_list(url: str, seen: set[str], fetcher: Fetcher) -> Reading:
    host = urlsplit(url).hostname or ""
    try:
        if read := SINGLE_PAGES.get(host):
            page = await fetcher.get(url)
            if page.gone:
                raise FetchError(f"Page not found: {url}")
            return Reading(events=read(page.url, page.text))
        pages = await LISTINGS[host].list_pages(url, fetcher)
    except BAD_DATA as exc:
        raise FetchError(f"Unexpected data on {url}") from exc
    if not pages:
        raise FetchError(f"Empty list on {url}")

    result = Reading(listed=set(pages))
    versions = {
        page: hashlib.sha256(f"{page}|{version}".encode()).hexdigest()
        for page, version in pages.items()
    }
    waiting = [page for page in pages if versions[page] not in seen]
    result.more = len(waiting) > PAGES_PER_VISIT
    for page_url in waiting[:PAGES_PER_VISIT]:
        try:
            page = await fetcher.get(page_url)
            event = None if page.gone else LISTINGS[host].read_page(page_url, page.text)
        except FetchError as exc:
            logger.warning("Page skipped: %s", exc)
            continue
        except BAD_DATA as exc:
            logger.warning("Unexpected data on %s: %r", page_url, exc)
            event = None
        result.read_keys.add(versions[page_url])
        if event:
            result.events.append(event)
    return result
