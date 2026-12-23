from datetime import UTC, datetime, timedelta

import pytest

from app.config import settings
from app.models import ChangeStatus, Event, EventChange, EventStatus

SOON = datetime.now(UTC) + timedelta(days=10)
SOURCE = {"name": "GDG Alger", "url": "https://gdg.test/alger/", "country_code": "DZ"}


@pytest.fixture
def admin(api, monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_API_KEY", "cle-de-test")
    api.headers["X-Admin-Key"] = "cle-de-test"
    return api


@pytest.fixture
async def event(session):
    event = Event(title="Hack", country_code="DZ", starts_at=SOON)
    session.add(event)
    await session.commit()
    return event


async def test_admin_is_closed_without_key(api, monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_API_KEY", "")
    assert (await api.get("/admin/sources", headers={"X-Admin-Key": ""})).status_code == 403
    monkeypatch.setattr(settings, "ADMIN_API_KEY", "secret")
    assert (await api.get("/admin/sources")).status_code == 403


async def test_source_lifecycle(admin):
    created = await admin.post("/admin/sources", json=SOURCE)
    assert created.status_code == 201
    assert created.json()["next_check_at"]
    assert (await admin.post("/admin/sources", json=SOURCE)).status_code == 409

    url = f"/admin/sources/{created.json()['id']}"
    paused = await admin.patch(url, json={"is_active": False})
    assert (paused.json()["is_active"], paused.json()["name"]) == (False, "GDG Alger")
    assert (await admin.post(f"{url}/check")).status_code == 409


@pytest.mark.parametrize(
    "bad", [{"country_code": "XX"}, {"timezone": "Mars/Base"}, {"url": "ftp://x.test"}]
)
async def test_invalid_source_is_refused(admin, bad):
    assert (await admin.post("/admin/sources", json=SOURCE | bad)).status_code in (400, 422)


async def test_approve_makes_event_public(admin, event):
    assert (await admin.get("/events")).json()["total"] == 0
    assert (await admin.post(f"/admin/events/{event.id}/approve")).status_code == 200
    assert (await admin.get("/events")).json()["total"] == 1


async def test_approve_change_applies_typed_value(admin, session, event):
    event.status = EventStatus.PUBLISHED
    change = EventChange(
        event_id=event.id,
        field="starts_at",
        new_value="2030-05-01T09:00:00Z",
        status=ChangeStatus.PENDING,
    )
    session.add(change)
    await session.commit()
    url = f"/admin/changes/{change.id}/approve"
    assert (await admin.post(url)).json()["status"] == "applied"
    assert (await admin.post(url)).status_code == 409
    await session.refresh(event)
    assert event.starts_at == datetime(2030, 5, 1, 9, tzinfo=UTC)


async def test_merge_duplicate(admin, session, event):
    other = Event(title="Hack !", starts_at=SOON)
    session.add(other)
    await session.commit()
    merged = await admin.post(f"/admin/events/{other.id}/merge-into/{event.id}")
    assert merged.json()["id"] == str(event.id)
    assert len((await admin.get("/admin/events")).json()) == 1
