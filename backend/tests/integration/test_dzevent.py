import httpx
import pytest

from app.config import settings
from app.models import Event, EventStatus, Source
from tests.integration.conftest import when

URL = "https://www.dzevent.com/api/v1/events?category=technologie"


def item(id_: int, title: str, **fields) -> dict:
    return {
        "id": id_,
        "title": title,
        "startsAt": when(20),
        "format": "physical",
        "scheduleStatus": "scheduled",
        "wilaya": {"names": {"fr": "Oran"}},
        "website": None,
        "cover": None,
        "url": f"https://www.dzevent.com/events/{id_}",
    } | fields


@pytest.fixture
def api_server(monkeypatch):
    monkeypatch.setattr(settings, "DZEVENT_API_KEY", "cle-test")
    calls = []
    pages = [
        [item(1, "Hackathon IA &amp; Data"), item(2, "Reporte", scheduleStatus="postponed")],
        [item(3, "Conference Cloud")],
    ]

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        number = int(request.url.params["page"])
        more = number < len(pages)
        body = {"data": pages[number - 1], "pagination": {"hasNextPage": more}}
        return httpx.Response(200, json=body)

    handler.calls = calls
    return handler


async def test_events_are_read_from_all_pages(api_server, visit, make_source, rows):
    await visit(await make_source(URL, kind="dzevent", follow_links=None), api_server)
    events = {e.title: e for e in await rows(Event)}
    assert set(events) == {"Hackathon IA & Data", "Conference Cloud"}
    event = events["Hackathon IA & Data"]
    assert (event.type, event.city, event.country_code) == ("hackathon", "Oran", "DZ")
    assert event.status == EventStatus.PENDING
    assert event.registration_url == "https://www.dzevent.com/events/1"
    assert all(c.headers["authorization"] == "Bearer cle-test" for c in api_server.calls)
    assert api_server.calls[0].url.params["category"] == "technologie"


async def test_key_never_goes_to_another_site(api_server, visit, make_source):
    source = await make_source("https://evil.test/?category=x", kind="dzevent", follow_links=None)
    await visit(source, api_server)
    assert {c.url.host for c in api_server.calls} == {"www.dzevent.com"}


@pytest.mark.parametrize("answer", [httpx.Response(401), httpx.Response(200, text="<html>")])
async def test_bad_answer_is_a_failure(api_server, visit, make_source, rows, answer):
    await visit(await make_source(URL, kind="dzevent", follow_links=None), lambda _: answer)
    [source] = await rows(Source)
    assert source.consecutive_failures == 1


async def test_missing_key_is_explained(monkeypatch, visit, make_source, rows):
    monkeypatch.setattr(settings, "DZEVENT_API_KEY", "")
    await visit(await make_source(URL, kind="dzevent", follow_links=None))
    [source] = await rows(Source)
    assert "DZEVENT_API_KEY" in source.last_error
