import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.models import Event, EventLevel, EventStatus, EventType, Tag

SOON = datetime.now(UTC) + timedelta(days=10)


@pytest.fixture
async def add(session):
    async def _add(title: str, tags: tuple[str, ...] = (), **fields) -> Event:
        defaults = {"status": EventStatus.PUBLISHED, "country_code": "DZ", "starts_at": SOON}
        event = Event(title=title, **(defaults | fields))
        event.tags = [await session.get(Tag, slug) for slug in tags]
        session.add(event)
        await session.commit()
        return event

    return _add


async def titles(api, **params) -> set[str]:
    response = await api.get("/events", params=params)
    assert response.status_code == 200, response.text
    return {e["title"] for e in response.json()["items"]}


async def test_health(api):
    assert (await api.get("/health")).json() == {"status": "ok"}


async def test_only_public_statuses_are_listed(api, add):
    for status in EventStatus:
        await add(status.value, status=status)
    assert await titles(api) == {"published", "to_confirm", "cancelled"}


async def test_pending_event_is_not_readable_by_id(api, add):
    event = await add("Secret", status=EventStatus.PENDING)
    assert (await api.get(f"/events/{event.id}")).status_code == 404


async def test_filters(api, add):
    await add("Hack", ("ai",), type=EventType.HACKATHON, is_free=True, level=EventLevel.BEGINNER)
    await add("Conf", ("web",), type=EventType.CONFERENCE, is_free=False, level=EventLevel.ALL)
    await add("Unknown", country_code="MA")

    assert await titles(api, country="dz") == {"Hack", "Conf"}
    assert await titles(api, type="hackathon") == {"Hack"}
    assert await titles(api, is_free=True) == {"Hack"}
    # A price that is not specified is neither free nor paid.
    assert await titles(api, is_free=False) == {"Conf"}
    assert await titles(api, tags=["ai", "web"]) == {"Hack", "Conf"}
    assert await titles(api, level="beginner") == {"Hack", "Conf"}


async def test_search_treats_wildcards_as_text(api, add):
    await add("100% Cloud")
    await add("DevFest Alger")
    assert await titles(api, q="devfest") == {"DevFest Alger"}
    assert await titles(api, q="%") == {"100% Cloud"}


async def test_past_events_hidden_by_default(api, add):
    now = datetime.now(UTC)
    await add("Over", starts_at=now - timedelta(days=5))
    await add("Ongoing", starts_at=now - timedelta(days=5), ends_at=now + timedelta(days=1))
    assert await titles(api) == {"Ongoing"}
    assert await titles(api, include_past=True) == {"Over", "Ongoing"}


async def test_pagination(api, add):
    for i in range(3):
        await add(f"E{i}", starts_at=SOON + timedelta(days=i))
    body = (await api.get("/events", params={"page": 2, "page_size": 2})).json()
    assert body["total"] == 3
    assert [e["title"] for e in body["items"]] == ["E2"]


async def test_country_counts_ignore_pending_and_past(api, add):
    await add("Visible")
    await add("Pending", status=EventStatus.PENDING)
    await add("Passe", starts_at=SOON - timedelta(days=60))
    countries = {c["code"]: c for c in (await api.get("/countries")).json()}
    assert countries["DZ"]["upcoming_events"] == 1
    assert countries["MA"]["upcoming_events"] == 0


async def test_error_format(api):
    response = await api.get(f"/events/{uuid.uuid4()}")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == 404


async def test_tags_are_seeded(api):
    assert len((await api.get("/tags")).json()) == 10


async def test_a_long_contest_is_sorted_by_its_end(api, add):
    now = datetime.now(UTC)
    await add("Contest", starts_at=now - timedelta(days=90), ends_at=now + timedelta(days=90))
    await add("Weekend", starts_at=now + timedelta(days=9))
    await add("Closing", starts_at=now - timedelta(days=9), ends_at=now + timedelta(days=1))
    items = (await api.get("/events")).json()["items"]
    assert [e["title"] for e in items] == ["Closing", "Weekend", "Contest"]
