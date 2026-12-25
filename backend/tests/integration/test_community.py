import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.models import (
    ChangeStatus,
    Event,
    EventChange,
    EventLink,
    EventReport,
    EventStatus,
    Notification,
    Source,
)
from app.services import admin

NOW = datetime.now(UTC).replace(microsecond=0)
SOON = NOW + timedelta(days=10)
CLUB = {"name": "Micro Club", "website": "https://club.test", "country_code": "DZ"}
SUBMISSION = {
    "title": "Club hackathon",
    "type": "hackathon",
    "starts_at": SOON.isoformat(),
    "country_code": "DZ",
    "city": "Alger",
    "tags": ["ai"],
}


@pytest.fixture
def login(api):
    """Create an account and log it in, in place of the previous one."""

    async def _login(name: str) -> None:
        api.cookies.clear()
        body = {"email": f"{name}@example.com", "password": "password123", "full_name": name}
        response = await api.post("/auth/register", json=body)
        if response.status_code == 409:
            response = await api.post("/auth/login", json=body)
        assert response.status_code < 300, response.text

    return _login


@pytest.fixture
async def club(api, login):
    await login("club")
    response = await api.put("/me/organizer", json=CLUB)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture
async def submitted(api, club):
    response = await api.post("/me/events", json=SUBMISSION)
    assert response.status_code == 201, response.text
    return response.json()


@pytest.fixture
async def published(session, submitted):
    await admin.moderate_event(session, uuid.UUID(submitted["id"]), True)
    return submitted


async def inbox(api) -> list[tuple[str, list[str]]]:
    items = (await api.get("/me/notifications")).json()["items"]
    return [(n["type"], n["fields"]) for n in items]


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/me/bookmarks"),
        ("PUT", f"/me/bookmarks/{uuid.uuid4()}"),
        ("GET", "/me/notifications"),
        ("PUT", "/me/organizer"),
        ("POST", "/me/events"),
        ("PATCH", f"/me/events/{uuid.uuid4()}"),
        ("POST", f"/events/{uuid.uuid4()}/report"),
    ],
)
async def test_everything_personal_needs_an_account(api, method, path):
    assert (await api.request(method, path, json={})).status_code == 401


async def test_bookmarks(api, login, published):
    await login("amina")
    url = f"/me/bookmarks/{published['id']}"
    assert [(await api.put(url)).status_code for _ in range(2)] == [204, 204]
    assert [e["id"] for e in (await api.get("/me/bookmarks")).json()] == [published["id"]]
    await login("other")
    assert (await api.get("/me/bookmarks")).json() == []
    await login("amina")
    assert (await api.delete(url)).status_code == 204
    assert (await api.get("/me/bookmarks")).json() == []


async def test_hidden_event_cannot_be_bookmarked(api, submitted):
    assert (await api.put(f"/me/bookmarks/{submitted['id']}")).status_code == 404


async def test_submission_waits_for_moderation(api, submitted, club):
    assert submitted["status"] == "pending"
    assert (submitted["organizer_name"], submitted["organizer_id"]) == ("Micro Club", club["id"])
    assert (await api.get("/events")).json()["total"] == 0


async def test_next_events_of_an_accepted_organizer_appear_at_once(api, session, published):
    later = {"title": "Robotics night", "starts_at": (SOON + timedelta(days=9)).isoformat()}
    second = (await api.post("/me/events", json=SUBMISSION | later)).json()
    assert second["status"] == "published"
    titles = {e["title"] for e in (await api.get("/events")).json()["items"]}
    assert titles == {"Club hackathon", "Robotics night"}
    # The same event again is still checked by hand.
    assert (await api.post("/me/events", json=SUBMISSION | later)).json()["status"] == "pending"
    await admin.moderate_event(session, uuid.UUID(published["id"]), False)
    await admin.moderate_event(session, uuid.UUID(second["id"]), False)
    other = SUBMISSION | {"title": "Linux party", "starts_at": (SOON + timedelta(30)).isoformat()}
    assert (await api.post("/me/events", json=other)).json()["status"] == "pending"


async def test_submission_needs_a_profile(api, login):
    await login("amina")
    assert (await api.post("/me/events", json=SUBMISSION)).status_code == 403


@pytest.mark.parametrize(
    "bad",
    [
        {"title": " "},
        {"starts_at": None},
        {"starts_at": "2030-01-01T10:00:00"},
        {"ends_at": (SOON - timedelta(days=1)).isoformat()},
        {"registration_url": "javascript:alert(1)"},
        {"is_free": True, "price": 100},
        {"team_min": 5, "team_max": 2},
        {"country_code": None},
        {"country_code": "XX"},
        {"tags": ["unknown"]},
    ],
)
async def test_invalid_submissions(api, club, bad):
    assert (await api.post("/me/events", json=SUBMISSION | bad)).status_code in (400, 422)


async def test_duplicate_submission_is_flagged(api, session, submitted):
    second = (await api.post("/me/events", json=SUBMISSION)).json()
    saved = await session.get(Event, uuid.UUID(second["id"]))
    assert str(saved.possible_duplicate_of) == submitted["id"]


async def test_organizer_page_lists_public_events(api, published, club):
    api.cookies.clear()
    assert (await api.get(f"/organizers/{club['id']}")).json()["name"] == "Micro Club"
    page = (await api.get("/events", params={"organizer": club["id"]})).json()
    assert page["total"] == 1
    assert (await api.get("/events", params={"organizer": str(uuid.uuid4())})).json()["total"] == 0


async def test_organizer_is_told_about_the_decision(api, published):
    assert await inbox(api) == [("submission_approved", [])]


async def test_pending_event_is_edited_directly(api, submitted):
    url = f"/me/events/{submitted['id']}"
    edited = (await api.patch(url, json={"city": "Oran", "tags": ["web"]})).json()
    assert (edited["city"], [t["slug"] for t in edited["tags"]]) == ("Oran", ["web"])
    assert edited["title"] == SUBMISSION["title"]
    assert (await api.patch(url, json={"starts_at": None})).status_code == 422
    past = {"ends_at": NOW.isoformat()}
    assert (await api.patch(url, json=past)).status_code == 400


async def test_published_event_edits_go_through_moderation(api, session, published):
    url = f"/me/events/{published['id']}"
    body = {"city": "Oran", "tags": ["web"], "title": SUBMISSION["title"]}
    edited = (await api.patch(url, json=body)).json()
    assert (edited["city"], edited["pending_changes"]) == ("Alger", ["city", "tags"])
    # A new request replaces the old one.
    await api.patch(url, json={"city": "Annaba"})
    changes = list(await session.scalars(select(EventChange)))
    assert {c.field: c.new_value for c in changes} == {"city": "Annaba", "tags": ["web"]}

    for change in changes:
        await admin.moderate_change(session, change.id, True)
    public = (await api.get(f"/events/{published['id']}")).json()
    assert (public["city"], [t["slug"] for t in public["tags"]]) == ("Annaba", ["web"])
    assert ("change_approved", ["city"]) in await inbox(api)


async def test_nobody_touches_the_event_of_another(api, login, published):
    await login("other")
    await api.put("/me/organizer", json=CLUB | {"name": "Other"})
    url = f"/me/events/{published['id']}"
    assert (await api.patch(url, json={"city": "Oran"})).status_code == 404
    assert (await api.post(f"{url}/cancel")).status_code == 404
    assert (await api.delete(url)).status_code == 404
    assert (await api.get("/me/events")).json() == []


async def test_cancellation_warns_followers(api, login, published):
    await login("amina")
    await api.put(f"/me/bookmarks/{published['id']}")
    await login("club")
    url = f"/me/events/{published['id']}"
    assert (await api.delete(url)).status_code == 409
    assert (await api.post(f"{url}/cancel")).json()["status"] == "cancelled"
    assert (await api.post(f"{url}/cancel")).status_code == 409
    await login("amina")
    assert await inbox(api) == [("event_cancelled", [])]


async def test_followers_get_one_alert_for_useful_changes_only(api, login, session, published):
    id_ = uuid.UUID(published["id"])
    await login("amina")
    await api.put(f"/me/bookmarks/{id_}")
    await admin.edit_field(session, id_, "description", "new text")
    assert await inbox(api) == []
    await admin.edit_field(session, id_, "city", "Oran")
    await admin.edit_field(session, id_, "city", "Oran")
    assert await inbox(api) == [("event_changed", ["city"])]


async def test_read_notifications(api, login, session, published):
    [mine] = (await api.get("/me/notifications")).json()["items"]
    url = f"/me/notifications/{mine['id']}/read"
    await login("other")
    assert (await api.post(url)).status_code == 404
    await login("club")
    assert (await api.get("/me/notifications")).json()["unread"] == 1
    assert (await api.post(url)).status_code == 204
    assert (await api.get("/me/notifications")).json()["unread"] == 0
    assert (await api.post("/me/notifications/read")).status_code == 204


async def test_withdraw_pending_event(api, session, submitted):
    assert (await api.delete(f"/me/events/{submitted['id']}")).status_code == 204
    assert await session.scalar(select(Event)) is None


async def test_report_reschedules_the_source_and_is_unique(api, login, session, published):
    source = Source(
        name="S",
        url="https://s.test",
        last_checked_at=NOW - timedelta(hours=5),
        next_check_at=NOW + timedelta(days=3),
    )
    session.add(source)
    await session.flush()
    session.add(
        EventLink(
            event_id=uuid.UUID(published["id"]),
            source_id=source.id,
            key="k",
            page_url="https://s.test/1",
            payload={},
        )
    )
    await session.commit()
    await login("amina")
    url = f"/events/{published['id']}/report"
    for reason in ("wrong_info", "cancelled"):
        assert (await api.post(url, json={"reason": reason})).status_code == 204
    reports = list(await session.scalars(select(EventReport)))
    assert [r.reason for r in reports] == ["cancelled"]
    await session.refresh(source)
    assert source.next_check_at <= datetime.now(UTC)


async def test_deleted_account_keeps_public_event(api, session, published):
    body = {"password": "password123"}
    assert (await api.post("/auth/me/delete", json=body)).status_code == 204
    event = await session.scalar(select(Event))
    assert (event.status, event.organizer_id) == (EventStatus.PUBLISHED, None)
    assert await session.scalar(select(Notification)) is None


async def test_merge_keeps_followers(api, login, session, published):
    other = Event(title="Copie", status=EventStatus.PUBLISHED, starts_at=SOON)
    session.add(other)
    await session.commit()
    await login("amina")
    await api.put(f"/me/bookmarks/{other.id}")
    await admin.merge_event(session, other.id, uuid.UUID(published["id"]))
    assert [e["id"] for e in (await api.get("/me/bookmarks")).json()] == [published["id"]]


async def test_admin_edit_is_recorded(session, published):
    id_ = uuid.UUID(published["id"])
    await admin.edit_field(session, id_, "price", "500")
    [change] = await session.scalars(select(EventChange))
    assert (change.field, change.status) == ("price", ChangeStatus.APPLIED)
