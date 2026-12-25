import json
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

import pytest

from app.dto.collect import ExtractedEvent
from app.models import EventFormat, EventType
from app.services.collect.classify import guess_tags, guess_type
from app.services.collect.extract import events_from_html, events_from_ics, links_from_html

FIXTURES = Path(__file__).parent.parent / "fixtures"
URL = "https://example.org/events/1"


def page(*nodes: dict) -> str:
    return "".join(f'<script type="application/ld+json">{json.dumps(n)}</script>' for n in nodes)


def one(**fields):
    [event] = events_from_html(
        page({"@type": "Event", "name": "DevFest", **fields}), URL, "Africa/Algiers"
    )
    return event


def test_real_gdg_page():
    html = (FIXTURES / "gdg_event.html").read_text()
    [event] = events_from_html(html, "https://gdg.community.dev/x/", "Africa/Algiers")
    assert event.title == "AI Fest 26: Annual Datathon Challenge"
    assert event.starts_at == datetime(2026, 6, 18, 15, tzinfo=UTC)
    assert (event.country_code, event.city) == ("DZ", "Mahelma")
    assert (event.is_free, event.price) == (True, None)
    assert event.format == EventFormat.ONSITE
    assert event.type == EventType.HACKATHON
    assert "ai" in event.tags


def test_real_gdg_chapter_links():
    html = (FIXTURES / "gdg_chapter.html").read_text()
    url = "https://gdg.community.dev/gdg-algiers/"
    links = links_from_html(html, url, "/events/details/", 40)
    assert len(links) >= 4
    assert all(link.startswith("https://gdg.community.dev/events/details/") for link in links)


def test_links_stay_on_same_site():
    html = '<a href="https://evil.test/events/1">x</a><a href="/events/2#top">y</a>'
    assert links_from_html(html, URL, "/events/", 10) == ["https://example.org/events/2"]


def test_missing_values_stay_unknown():
    event = one()
    assert event.starts_at is event.is_free is event.price is event.country_code is None


def test_local_time_is_converted():
    assert one(startDate="2030-05-01T09:00").starts_at == datetime(2030, 5, 1, 8, tzinfo=UTC)


@pytest.mark.parametrize(
    ("offers", "expected"),
    [
        ({"price": 0}, (True, None, None)),
        ({"price": "1500", "priceCurrency": "dzd"}, (False, Decimal(1500), "DZD")),
        ([{"price": 0}, {"price": 20, "priceCurrency": "EUR"}], (None, None, None)),
        ({"price": "gratuit"}, (None, None, None)),
        ({"price": "NaN"}, (None, None, None)),
    ],
)
def test_prices(offers, expected):
    event = one(offers=offers)
    assert (event.is_free, event.price, event.currency) == expected


def test_country_names():
    for name in ("Algeria", "Algérie", "DZ", {"@type": "Country", "name": "Algeria"}):
        location = {"@type": "Place", "address": {"addressCountry": name}}
        assert one(location=location).country_code == "DZ"


def test_dangerous_links_are_dropped():
    event = one(image="javascript:alert(1)", organizer={"name": "X", "url": "data:text/html,x"})
    assert event.image_url is event.organizer_url is None


def test_html_is_stripped_and_broken_json_ignored():
    html = '<script type="application/ld+json">{oops</script>' + page(
        {"@graph": [{"@type": "BusinessEvent", "name": "A", "description": "<p>Salut</p>"}]}
    )
    [event] = events_from_html(html, URL, "UTC")
    assert event.description == "Salut"


def test_ics():
    content = (FIXTURES / "club.ics").read_text()
    ctf, workshop = events_from_ics(content, URL, "Africa/Algiers")
    assert ctf.starts_at == datetime(2030, 3, 9, 23, tzinfo=UTC)
    assert ctf.type == EventType.CTF
    assert workshop.cancelled


@pytest.mark.parametrize(
    ("title", "expected"),
    [
        ("DataHack 3.0", EventType.HACKATHON),
        ("DevFest Algiers", EventType.CONFERENCE),
        ("Atelier Docker", EventType.WORKSHOP),
        ("Startup Weekend Oran", EventType.STARTUP_WEEKEND),
        ("Soirée du club", EventType.OTHER),
    ],
)
def test_types(title, expected):
    assert guess_type(title, None) == expected


def test_tags_need_whole_words():
    assert guess_tags("Email et mairie", "Cocktail") == []


def test_an_end_before_the_start_is_ignored():
    start = datetime(2027, 3, 23, 9, tzinfo=UTC)
    event = ExtractedEvent(
        key="a", page_url="", title="A", starts_at=start, ends_at=start.replace(year=2026)
    )
    assert event.starts_at == start and event.ends_at is None
