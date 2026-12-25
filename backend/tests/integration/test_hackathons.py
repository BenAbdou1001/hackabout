"""Lists of hackathons: Unstop, FindHackathons, Hackathons UK, Opendata.ch, Yat's List."""

import json
from datetime import UTC, datetime, timedelta

import pytest

from app.dto.collect import ExtractedEvent
from app.models import Event, EventStatus
from app.services import details
from app.services.collect import hackathons
from app.services.collect.places import locate, mentioned_country
from app.services.imports import import_events
from tests.integration.conftest import when
from tests.integration.test_world import server, world  # noqa: F401

NOW = datetime.now(UTC)
DAY = (NOW + timedelta(days=40)).replace(hour=0, minute=0, second=0, microsecond=0)
UNSTOP = "https://unstop.com/api/public/opportunity/search-result?opportunity=hackathons"
YAT = "https://yatslist.com/hackathons.json"
FIND = "https://findhackathons.com/sitemap.xml"


def india(days: int, clock: str = "09:00:00") -> str:
    return f"{(DAY + timedelta(days=days)).date()}T{clock}+05:30"


def step(title: str, start: str, end: str) -> dict:
    return {"details": [{"title": title, "start_date": start, "end_date": end}]}


def contest(number: int, title: str, **fields) -> dict:
    return {
        "id": number, "title": title, "seo_url": f"https://unstop.com/hackathons/x-{number}",
        "region": "offline", "details": "<p>Build it.</p>", "rounds": [], "updated_at": "1",
        "address_with_country_logo": {"city": "Pune", "country": {"name": "India"}},
        "regnRequirements": {"end_regn_dt": india(-10), "min_team_size": 2, "max_team_size": 4},
        "prizes": [{"rank": "Winner", "cash": 50000, "currencyCode": "INR"}],
        "filters": [{"type": "eligible", "name": "Undergraduate"}],
        "organisation": {"name": "MIT Pune"},
    } | fields  # fmt: skip


def unstop(*items: dict) -> dict[str, object]:
    pages: dict[str, object] = {f"{UNSTOP}&page=1": {"data": {"data": items, "last_page": 1}}}
    for item in items:
        pages[f"{hackathons.UNSTOP}/competition/{item['id']}"] = {"data": {"competition": item}}
    return pages


async def test_unstop_reads_the_final_not_the_registration(world, visit, rows):  # noqa: F811
    items = [
        contest(
            1,
            "Hack Pune",
            rounds=[
                step("Online PPT submission", india(-20), india(-12)),
                step("24-hour offline finale", india(0), india(1)),
            ],
        ),
        contest(2, "Web Hack", region="online", rounds=[
            step("Registration", india(-30), india(-1)),
            step("Build", india(0, "00:00:00"), india(3, "23:59:00")),
        ]),
        contest(3, "Mystery Hack"),
        contest(4, "Python Debugging Test"),
    ]  # fmt: skip
    source = await world(UNSTOP, "opendata")
    await visit(source, server(unstop(*items)))
    events = {e.title: e for e in await rows(Event)}
    assert set(events) == {"Hack Pune", "Web Hack", "Mystery Hack"}

    pune = events["Hack Pune"]
    assert (pune.country_code, pune.city, pune.format) == ("IN", "Pune", "onsite")
    assert pune.starts_at == datetime.fromisoformat(india(0))
    assert (pune.status, pune.type) == (EventStatus.PUBLISHED, "hackathon")
    assert (pune.team_min, pune.team_max, pune.prizes) == (2, 4, "Winner: 50,000 INR")
    # Nothing says it is free.
    assert pune.is_free is None
    # Without a country, midnight in India would show as the day before.
    web = events["Web Hack"]
    assert (web.starts_at, web.ends_at) == (DAY, DAY + timedelta(days=3))
    assert events["Mystery Hack"].status == EventStatus.PENDING

    # Only the page that changed is read again; a closed registration is not a cancellation.
    calls: list[str] = []
    changed = unstop(items[1] | {"updated_at": "2", "title": "Web Hack Two"})
    for _ in range(3):
        await visit(source, server(changed, calls))
    assert len([c for c in calls if "/competition/" in c]) == 1
    events = {e.title: e for e in await rows(Event)}
    assert events["Hack Pune"].status == EventStatus.PUBLISHED
    assert "Web Hack Two" in events


@pytest.mark.parametrize(
    ("text", "first", "last"),
    [
        ("Date: 21st January 2027", "2027-01-21", "2027-01-21"),
        ("Event Dates: 18th - 19th Feb 2027", "2027-02-18", "2027-02-19"),
        ("Date: 1 Jan 2027\nFinal date: 3 Mar 2027", None, None),
        ("Date: 31 February 2027", None, None),
    ],
)
def test_dates_written_in_the_description(text, first, last):
    found = hackathons._written_dates(text)
    assert [d and d.date().isoformat() for d in found] == [first, last]


def find_page(name: str, place: str, sentence: str) -> str:
    return (
        f"<body><h1>{name}</h1><p>Rice · {place} · hack.test · Last checked today</p>"
        f"<a href='https://sponsor.test'>S</a><a href='https://www.hack.test/'>Apply</a>"
        f"<p>{name} is a student hackathon. It is free to attend. {sentence} "
        "$25K+ in prizes.</p></body>"
    )


async def test_find_hackathons_ignores_estimated_dates(world, visit, rows):  # noqa: F811
    year = NOW.year + 1
    root = "https://findhackathons.com/hackathons"
    pages = {
        FIND: "".join(
            f"<loc>{root}{p}</loc>" for p in ("", "/open", "/in/texas", "/owl", "/guess", "/maple")
        ),
        f"{root}/owl": find_page(
            "Owl Hacks", "Houston, TX",
            f"Owl Hacks {year} runs Feb 27–Mar 1, {year}. Applications are open until Jan 6.",
        ),
        f"{root}/guess": find_page(
            "Guess Hacks", "Austin, TX",
            f"Dates shown are estimated. Guess Hacks {year} runs May 1–2, {year}.",
        ),
        f"{root}/maple": find_page(
            "Maple Hacks", "Toronto, ON", f"Maple Hacks {year} runs May 1, {year}."
        ),
    }  # fmt: skip
    await visit(await world(FIND, "opendata"), server(pages))
    owl, maple = sorted(await rows(Event), key=lambda e: e.title, reverse=True)
    assert (owl.title, owl.country_code, owl.city) == (f"Owl Hacks {year}", "US", "Houston")
    assert (owl.starts_at.date().isoformat(), owl.ends_at.date().isoformat()) == (
        f"{year}-02-27", f"{year}-03-01",
    )  # fmt: skip
    assert owl.registration_deadline.date().isoformat() == f"{year}-01-06"
    assert (owl.registration_url, owl.is_free) == ("https://www.hack.test/", True)
    assert owl.prizes == "$25K+ in prizes"
    assert maple.country_code == "CA"


def entry(title: str, url: str = "https://hack.test/", **fields) -> dict:
    return {
        "title_en": title, "url": url, "source": "黑123", "city": "多伦多", "region": "北美",
        "format": "线下", "start": DAY.date().isoformat(), "end": None,
        "deadline": when(30)[:10], "summary_en": "A hackathon.", "prize_en": "$500（现金）",
        "link": f"https://yatslist.com/hackathons/h/{title.split()[0].lower()}/?ref=agent",
    } | fields  # fmt: skip


async def test_yats_list_keeps_only_what_may_be_reused(world, visit, rows):  # noqa: F811
    online = {"format": "线上", "city": "线上", "start": when(-5)[:10]}
    items = [
        entry("Maple Hack", "https://maple.test/"),
        entry("Cloud Hack", "https://cloud.test/", **online),
        entry("Opened Hack", "https://opened.test/", start=when(5)[:10]),
        entry("Boston Hack", "https://boston.test/", city="剑桥"),
        entry("Copied Hack", "https://copied.test/", source="Devpost"),
        entry("Closed Hack", "https://closed.devpost.com/"),
        entry("Luma Hack", "https://luma.com/x"),
        entry("Best Films", "https://films.test/"),
        entry("Bad Hack", "javascript:alert(1)"),
        entry("Owl Hacks (a student hackathon in Houston)", "https://www.hack.test/", city="?"),
    ]
    await visit(await world(YAT, "opendata"), server({YAT: {"hackathons": items}}))
    events = {e.title: e for e in await rows(Event)}
    assert set(events) == {"Maple Hack", "Cloud Hack", "Opened Hack", "Boston Hack", "Owl Hacks"}
    assert events["Owl Hacks"].status == EventStatus.PENDING

    # A trusted source that knows the place completes and publishes the waiting record.
    root = "https://findhackathons.com/hackathons/owl"
    sentence = f"Owl Hacks {DAY.year} runs {DAY:%b} {DAY.day}, {DAY.year}."
    owl_page = find_page("Owl Hacks", "Houston, TX", sentence)
    await visit(await world(FIND, "opendata"), server({FIND: f"<loc>{root}</loc>", root: owl_page}))
    [owl] = [e for e in await rows(Event) if e.title.startswith("Owl")]
    assert (owl.status, owl.country_code, owl.city) == (EventStatus.PUBLISHED, "US", "Houston")
    maple = events["Maple Hack"]
    assert (maple.country_code, maple.city, maple.prizes) == ("CA", "Toronto", None)
    # Its rule: link to its own page.
    assert maple.source_url == "https://yatslist.com/hackathons/h/maple/"
    assert maple.registration_url == "https://maple.test/"
    assert events["Boston Hack"].country_code == "US"
    # An online contest lasts until the deadline; on site, that "start" is not the event.
    assert events["Cloud Hack"].ends_at.date().isoformat() == when(30)[:10]
    assert events["Opened Hack"].starts_at is None


async def test_uk_and_swiss_lists(world, visit, rows):  # noqa: F811
    uk, swiss = "https://www.hackathons.org.uk/events/", "https://opendata.ch/hackathons/"
    date = f"{DAY.day} {DAY:%b} {DAY.year}"
    card = (
        "<div data-event-card><a href='https://aston.test/'></a><h4>AstonHack</h4>"
        f"<span>Physical</span><span>{date} - {date}</span>"
        "<span>Aston University, Birmingham</span></div>"
    )
    node = {"@type": "Event", "name": "GovTech Bern", "startDate": when(50)}
    pages = {
        uk: card,
        swiss: "<a href='/hackathons/govtech/'>x</a><a href='/about/'>y</a>",
        f"{swiss}govtech/": f'<script type="application/ld+json">{json.dumps(node)}</script>',
    }
    for url in (uk, swiss):
        await visit(await world(url, "opendata"), server(pages))
    aston, bern = await rows(Event)
    assert (aston.country_code, aston.city, aston.starts_at) == ("GB", "Birmingham", DAY)
    assert (bern.country_code, bern.type) == ("CH", "hackathon")


async def test_unstop_pages_are_not_read_twice(world, visit, session):  # noqa: F811
    item = contest(1, "Hack Pune", rounds=[step("Offline final", india(0), india(1))])
    await visit(await world(UNSTOP, "opendata"), server(unstop(item)))
    assert await details.next_events(session, 5) == []


@pytest.mark.parametrize(
    ("text", "likely", "sure", "found"),
    [
        ("Cambridge, MA", (), None, ("US", "Cambridge")),
        ("Toronto", (), None, ("CA", "Toronto")),
        ("Chiang Mai, Thailand", (), None, ("TH", "Chiang Mai")),
        ("旧金山", ("US", "CA"), None, ("US", "San Francisco")),
        ("London", ("CA",), None, ("CA", "London")),
        ("Tinyville", (), "IN", ("IN", "Tinyville")),
        ("Somewhere", (), None, (None, None)),
        ("", (), None, (None, None)),
    ],
)
def test_locate(text, likely, sure, found):
    assert locate(text, likely, sure) == found


def test_mentioned_country():
    assert mentioned_country("A hackathon in Patiala, India") == "IN"
    assert mentioned_country("From India to Japan") is None


async def test_one_site_for_several_cities(session, rows):
    def hub(city: str, title: str) -> ExtractedEvent:
        url = "https://hub.test/hackathon"
        return ExtractedEvent(
            key=url, page_url=url, registration_url=url, title=title, type="hackathon",
            starts_at=DAY, country_code="NG", city=city,
        )  # fmt: skip

    lagos, ogun = hub("Lagos", "Health Hack Lagos"), hub("Ogun", "Health Hack Ogun")
    assert await import_events(session, [lagos, ogun]) == (2, 0)
    assert await import_events(session, [lagos, hub("Ikeja", "Health Hack")]) == (0, 2)


@pytest.mark.parametrize(
    ("title", "details", "kind"),
    [
        ("Hack Pune", "", "hackathon"),
        ("Showdown", "The premier hackathon of the college", "hackathon"),
        ("0xTi", "A capture the flag contest", "ctf"),
        ("Innov-AI-thon", "", "hackathon"),
        ("SQL Mania", "Queries and Python", "other"),
        ("Robo Race", "The robot must meet the prescribed weight", "other"),
        ("Code Wars", "First round on HackerRank", "other"),
    ],
)
def test_unstop_type(title, details, kind):
    assert hackathons._unstop_type(title, details) == kind


async def test_open_hackathons_and_belgium(world, visit, rows):  # noqa: F811
    def item(name: str, **fields) -> dict:
        return {
            "id": name.lower(), "name": name, "official_url": f"https://{name.lower()}.test/",
            "start_date": DAY.date().isoformat(), "end_date": DAY.date().isoformat(),
            "deadline": when(30), "mode": "offline", "country": "Senegal", "city": "Dakar",
            "fee": "Free", "prize": {"label": "$500"}, "verification_status": "verified",
        } | fields  # fmt: skip

    files = "https://raw.githubusercontent.com/iamaanahmad/OpenHackathons/main/data/events.json"
    items = [
        item("Teranga"),
        item("Remote", mode="online"),
        item("Doubtful", verification_status="unverified"),
        item("Copied", official_url="https://copied.devpost.com/"),
        item("Indian", official_url="https://api.unstop.com/hackathons/x"),
    ]
    belgium = "https://hackathon.be/calendar.ics"
    last = DAY + timedelta(days=2)
    calendar = (
        "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:gent\r\nSUMMARY:Gent Game Jam\r\n"
        f"DTSTART;VALUE=DATE:{DAY:%Y%m%d}\r\nDTEND;VALUE=DATE:{last:%Y%m%d}\r\n"
        "LOCATION:Game Nest\\, Main street 48A\\, Ghent\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"
    )
    await visit(await world(files, "opendata"), server({files: items}))
    await visit(await world(belgium, "opendata"), server({belgium: calendar}))
    events = {e.title: e for e in await rows(Event)}
    assert set(events) == {"Teranga", "Remote", "Gent Game Jam"}
    teranga, gent = events["Teranga"], events["Gent Game Jam"]
    assert (teranga.country_code, teranga.city, teranga.prizes) == ("SN", "Dakar", "$500")
    assert (teranga.type, teranga.status) == ("hackathon", EventStatus.PUBLISHED)
    assert (events["Remote"].format, events["Remote"].country_code) == ("online", None)
    assert (gent.country_code, gent.city, gent.venue) == ("BE", "Ghent", "Game Nest")
    # The end of a calendar entry is the day after its last day.
    assert gent.ends_at - gent.starts_at == timedelta(days=1)
