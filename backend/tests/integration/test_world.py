"""Open databases, sitemaps, official sites and completion of records."""

import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import httpx
import pytest
from sqlalchemy import select

from app.exceptions import BadRequest, ServiceUnavailable
from app.models import Event, EventStatus, SeenPost, Source
from app.services import details, poster
from app.services.collect import opendata, sitemap
from app.services.collect.extract import events_from_html
from app.services.collect.fetcher import Fetcher
from app.services.poster import PosterReading
from tests.integration.conftest import when

DAY = (datetime.now(UTC) + timedelta(days=40)).replace(hour=0, minute=0, second=0, microsecond=0)
DEV = "https://developers.events/all-events.json"
MAP = "https://gdg.community.dev/sitemap.xml"
SITE = "https://bigconf.test/"


def server(pages: dict[str, object], calls: list[str] | None = None):
    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if calls is not None and not url.endswith("robots.txt"):
            calls.append(url)
        body = pages.get(url)
        if body is None:
            return httpx.Response(404)
        return httpx.Response(200, text=body if isinstance(body, str) else json.dumps(body))

    return handler


def conference(name: str, **fields) -> dict:
    return {
        "name": name,
        "date": [int(DAY.timestamp() * 1000)],
        "hyperlink": f"https://{name.split()[0].lower()}.test",
        "location": "Paris (France)",
        "city": "Paris",
        "country": "France",
        "status": "open",
        "tags": [{"key": "tech", "value": "ai"}, {"key": "language", "value": "french"}],
    } | fields


@pytest.fixture
async def world(make_source):
    async def _make(url: str, kind: str) -> Source:
        return await make_source(
            url, kind=kind, follow_links=None, country_code=None, timezone="UTC", is_trusted=True
        )

    return _make


async def test_developers_events(world, visit, rows):
    online = {"location": "Online", "city": "Online", "country": "Online"}
    items = [
        conference("Alpha 2027"),
        conference("Beta", **online),
        conference("Gamma", status="Postponed in Automn"),
        conference("Delta", location="Oslo (Norway) & Online", city="Oslo", country="Norway"),
        conference("Omega", status="Canceled"),
    ]
    await visit(await world(DEV, "opendata"), server({DEV: items}))
    events = {e.title: e for e in await rows(Event)}
    assert set(events) == {"Alpha 2027", "Beta", "Delta", "Omega"}
    alpha = events["Alpha 2027"]
    assert (alpha.country_code, alpha.city, alpha.format) == ("FR", "Paris", "onsite")
    assert (alpha.type, alpha.language, alpha.starts_at) == ("conference", "French", DAY)
    assert alpha.status == EventStatus.PUBLISHED
    assert (events["Beta"].format, events["Beta"].country_code) == ("online", None)
    assert (events["Delta"].format, events["Delta"].country_code) == ("hybrid", "NO")
    assert events["Omega"].status == EventStatus.PENDING


async def test_confs_tech_merges_topics_and_known_events(world, visit, rows):
    await visit(await world(DEV, "opendata"), server({DEV: [conference("Alpha 2027")]}))
    raw = opendata.CONFS_FILES + "main/conferences/x/"
    item = {
        "name": "Alpha Conference", "url": "https://www.alpha.test/", "city": "Paris",
        "startDate": DAY.date().isoformat(), "country": "France", "online": False,
    }  # fmt: skip
    files = [{"name": f"{t}.json", "download_url": f"{raw}{t}.json"} for t in ("data", "security")]
    files.append({"name": "x.json", "download_url": "https://evil.test/x.json"})
    pages = {
        f"{opendata.CONFS_FOLDER}/{datetime.now(UTC).year}": files,
        f"{raw}data.json": [item],
        f"{raw}security.json": [item, item | {"name": "Other", "url": "https://other.test"}],
    }
    calls: list[str] = []
    await visit(
        await world("https://github.com/tech-conferences/conference-data", "opendata"),
        server(pages, calls),
    )
    # Same site, same day: the conference already known is not created twice.
    assert {e.title for e in await rows(Event)} == {"Alpha 2027", "Other"}
    assert not [c for c in calls if "evil" in c]


async def test_unknown_open_data_is_refused():
    with pytest.raises(BadRequest):
        opendata.check_url("https://evil.test/all.json")


def month(offset: int) -> str:
    now = datetime.now(UTC)
    index = now.year * 12 + now.month - 1 + offset
    return f"https://gdg.community.dev/sitemap-events-{index // 12}-{index % 12 + 1:02d}.xml"


def urls(*entries: tuple[str, str]) -> str:
    return "".join(f"<url><loc>{u}</loc><lastmod>{d}</lastmod></url>" for u, d in entries)


def gdg_page(name: str, country: str = "FR", start: str | None = None) -> str:
    place = {"@type": "Place", "address": {"addressCountry": country, "addressLocality": "Lyon"}}
    node = {"@type": "Event", "name": name, "startDate": start or when(35), "location": place}
    return f'<script type="application/ld+json">{json.dumps(node)}</script>'


async def test_sitemap_reads_each_version_once(world, visit, rows, monkeypatch):
    monkeypatch.setattr(sitemap, "PAGES_PER_VISIT", 2)
    links = [f"https://gdg.community.dev/events/details/{i}/" for i in range(3)]
    listing = [(u, "2026-01-01") for u in links]
    pages = {
        MAP: f"<loc>{month(1)}</loc><loc>{month(-5)}</loc>",
        month(1): urls(*listing, ("https://evil.test/x", "2026-01-01")),
    } | {u: gdg_page(f"DevFest {i} {'abc'[i] * 9}") for i, u in enumerate(links)}
    source = await world(MAP, "sitemap")

    await visit(source, server(pages))
    assert len(await rows(Event)) == 2
    [saved] = await rows(Source)
    assert saved.next_check_at < datetime.now(UTC) + timedelta(hours=2)  # the next visit comes soon

    await visit(source, server(pages))
    assert len(await rows(Event)) == 3

    calls: list[str] = []
    await visit(source, server(pages, calls))
    assert not [c for c in calls if "/details/" in c]
    assert not [c for c in calls if "evil" in c]
    assert {e.status for e in await rows(Event)} == {EventStatus.PUBLISHED}

    pages[month(1)] = urls((links[0], "2026-02-02"), *listing[1:])
    pages[links[0]] = gdg_page("DevFest moved", start=when(50))
    await visit(source, server(pages))
    assert "DevFest moved" in {e.title for e in await rows(Event)}


@pytest.mark.parametrize(
    ("offset", "expected"), [("+01:00", None), ("-05:00", "US"), ("+00:00", "US")]
)
def test_default_country_of_the_platform(offset, expected):
    html = gdg_page("Meetup", "US", f"2027-05-01T19:00:00{offset}")
    [event] = events_from_html(html, "https://gdg.community.dev/x", "UTC")
    assert event.country_code == expected


def reading(**fields) -> PosterReading:
    base = dict.fromkeys(PosterReading.model_fields) | {
        "is_tech_event": True, "title": "Big Conf 2027", "type": "conference", "country": "PT",
        "city": "Lisbonne", "starts_at": DAY.date().isoformat(), "tags": [], "doubts": [],
        "price": 99.0, "currency": "EUR", "eligibility": "18 or older", "open_to_all": True,
    }  # fmt: skip
    return PosterReading(**(base | fields))


@pytest.fixture
def model(monkeypatch):
    state = SimpleNamespace(answer=reading(), texts=[])

    async def ask(content, tag_slugs, published=None):
        state.texts.append(content[0]["text"])
        if isinstance(state.answer, Exception):
            raise state.answer
        return state.answer

    monkeypatch.setattr(poster, "_ask", ask)
    return state


PAGES = {
    SITE: '<title>Big Conf</title><meta property="og:image" content="/a.png">'
    '<a href="/about">x</a><a href="/tickets">Billets</a><p>Bienvenue</p>',
    f"{SITE}tickets": "<p>Standard ticket: 99 EUR</p>",
}


async def test_official_site_with_its_ticket_page(world, visit, rows, model):
    source = await world(SITE, "page")
    await visit(source, server(PAGES))
    [event] = await rows(Event)
    assert (event.title, event.country_code, event.price) == ("Big Conf 2027", "PT", 99)
    assert (event.eligibility, event.open_to_all) == ("18 or older", True)
    assert event.status == EventStatus.PUBLISHED
    assert event.image_url == f"{SITE}a.png"
    assert "price" in event.ai_fields
    assert "99 EUR" in model.texts[0]

    await visit(source, server(PAGES))
    assert len(model.texts) == 1  # identical page: not read again

    # The next edition is a separate record.

    later = (DAY + timedelta(days=364)).date().isoformat()
    model.answer = reading(starts_at=later, title="Big Conf 2028")
    await visit(source, server(PAGES | {SITE: "<p>See you next year</p>"}))
    assert len(await rows(Event)) == 2


async def test_site_without_a_next_date(world, visit, rows, model):
    model.answer = reading(starts_at=None)
    await visit(await world(SITE, "page"), server(PAGES))
    assert not await rows(Event)
    assert len(await rows(SeenPost)) == 1
    [source] = await rows(Source)
    assert source.consecutive_failures == 0


@pytest.fixture
async def published(session):
    async def _make(**fields) -> Event:
        base = {
            "title": "Big Conf", "starts_at": DAY, "status": EventStatus.PUBLISHED,
            "registration_url": SITE, "country_code": "PT",
        }  # fmt: skip
        event = Event(**(base | fields))
        session.add(event)
        await session.commit()
        return event

    return _make


@pytest.fixture
def complete(session_factory):
    async def public(host: str, port: int) -> list[str]:
        return ["93.184.216.34"]

    async def _complete(event: Event, calls: list[str] | None = None) -> list[str]:
        transport = httpx.MockTransport(server(PAGES, calls))
        async with httpx.AsyncClient(transport=transport) as client:
            fetcher = Fetcher(client, delay=0, resolver=public)
            return await details.complete(session_factory, event.id, fetcher)

    return _complete


async def test_details_fill_only_what_is_missing(published, complete, rows, model):
    event = await published(eligibility="By invitation")
    assert "price" in await complete(event)
    [saved] = await rows(Event)
    assert (saved.price, saved.currency, saved.is_free) == (99, "EUR", False)
    assert (saved.eligibility, saved.title) == ("By invitation", "Big Conf")
    assert "price" in saved.ai_fields
    assert "eligibility" not in saved.ai_fields


async def test_details_of_another_edition_are_ignored(published, complete, rows, model):
    model.answer = reading(starts_at=(DAY - timedelta(days=365)).date().isoformat())
    assert await complete(await published()) == []
    [saved] = await rows(Event)
    assert (saved.price, saved.details_checked_at is None) == (None, False)


async def test_closed_sites_are_never_visited(published, complete, model):
    calls: list[str] = []
    assert await complete(await published(registration_url="https://luma.com/abc"), calls) == []
    assert not calls


async def test_quota_leaves_the_event_for_later(published, complete, session, model):
    model.answer = ServiceUnavailable("Quota")
    event = await published()
    with pytest.raises(ServiceUnavailable):
        await complete(event)
    assert [e.id for e in await details.next_events(session, 5)] == [event.id]


async def test_details_skip_events_of_organizers_and_past(published, session):
    await published(starts_at=DAY - timedelta(days=90))
    await published(status=EventStatus.PENDING)
    await published(registration_url=None)
    assert await details.next_events(session, 5) == []


async def test_search_by_words_and_country(api, published):
    await published(title="React Conf", city="Berlin", country_code="DE")
    await published(title="React Day", city="Paris", country_code="FR", open_to_all=True)

    async def titles(**params) -> list[str]:
        response = await api.get("/events", params=params)
        return [e["title"] for e in response.json()["items"]]

    assert await titles(q="paris react") == ["React Day"]
    assert await titles(q="react Germany") == ["React Conf"]
    assert await titles(q="allemagne") == ["React Conf"]
    assert await titles(q="react tokyo") == []
    assert await titles(open_to_all=True) == ["React Day"]
    assert len(await titles(region="europe")) == 2
    assert await titles(region="asia") == []


async def test_rejected_event_does_not_come_back(world, visit, rows, session):
    await visit(await world(DEV, "opendata"), server({DEV: [conference("Alpha 2027")]}))
    event = await session.scalar(select(Event))
    event.status = EventStatus.REJECTED
    await session.commit()
    other = "https://hackathons.hackclub.com/api/events/upcoming"
    item = {
        "name": "Alpha 2027", "website": "https://alpha.test", "start": DAY.isoformat(),
        "city": "Paris", "countryCode": "FR", "virtual": False,
    }  # fmt: skip
    await visit(await world(other, "opendata"), server({other: [item]}))
    [event] = await rows(Event)
    assert event.status == EventStatus.REJECTED


@pytest.mark.parametrize(
    ("name", "city", "count"),
    [
        ("DeveloperWeek", "Paris", 1),
        ("Developer Week 2027", "Lyon", 2),
        ("Developer Day", "Paris", 2),
    ],
)
async def test_year_and_spaces_do_not_make_another_event(world, visit, rows, name, city, count):
    items = [conference("Developer Week"), conference(name, city=city, hyperlink="https://x.test")]
    await visit(await world(DEV, "opendata"), server({DEV: items}))
    events = await rows(Event)
    assert len(events) == count
    assert all(e.ai_fields is None for e in events)


async def test_readable_address(api, published):
    event = await published(title="DevFest Alger 2027 : l'été !")
    assert event.slug.startswith("devfest-alger-2027-l-ete-")
    by_slug = (await api.get(f"/events/{event.slug}")).json()
    assert by_slug == (await api.get(f"/events/{event.id}")).json()
    assert (await api.get("/events/unknown")).status_code == 404
    other = await published(title="مؤتمر")
    assert other.slug.startswith("event-")
    hidden = await published(title="Cache", status=EventStatus.PENDING)
    assert (await api.get(f"/events/{hidden.slug}")).status_code == 404


async def test_country_page(api, published, session):
    await published(country_code="DZ", type="hackathon", capacity=200)
    await published(country_code="DZ", type="hackathon")
    old = await published(country_code="DZ", type="meetup")
    old.created_at = datetime.now(UTC) - timedelta(days=5)
    await session.commit()
    await published(country_code="DZ", starts_at=DAY - timedelta(days=90))
    await published(country_code="DZ", status=EventStatus.PENDING)

    page = (await api.get("/countries/dz")).json()
    assert (page["name"], page["subregion"]) == ("Algeria", "North Africa")
    assert (page["upcoming_events"], page["new_events"]) == (3, 2)
    assert page["by_type"] == {"hackathon": 2, "meetup": 1}
    assert (await api.get("/countries/zz")).status_code == 404

    [first, *_] = (await api.get("/countries")).json()
    assert (first["code"], first["new_events"]) == ("DZ", 2)
    for region, total in (("mena", 3), ("africa", 3), ("middle_east", 0)):
        found = (await api.get("/events", params={"region": region})).json()
        assert found["total"] == total


async def test_official_sites_come_before_details(make_source, session):
    assert not await details.sites_waiting(session)
    source = await make_source(SITE, kind="page", follow_links=None)
    source = await session.merge(source)
    source.last_error = poster.QUOTA_REACHED
    await session.commit()
    assert await details.sites_waiting(session)
