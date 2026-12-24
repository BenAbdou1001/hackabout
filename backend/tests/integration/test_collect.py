from datetime import UTC, datetime, timedelta

import httpx
import pytest
from sqlalchemy import select

from app.models import ChangeStatus, Event, EventChange, EventStatus, Source
from app.services.collect.run import next_interval
from tests.integration.conftest import BASE, when


async def test_untrusted_source_goes_to_moderation(site, visit, make_source, rows):
    site.put("a")
    await visit(await make_source())
    [event] = await rows(Event)
    assert (event.status, event.country_code) == (EventStatus.PENDING, "DZ")


async def test_trusted_source_publishes_only_complete_events(site, visit, make_source, rows):
    site.put("a")
    site.put("b", name="Conference without date", startDate=None)
    await visit(await make_source(is_trusted=True))
    status = {e.title: e.status for e in await rows(Event)}
    assert status == {
        "Hackathon Alger": EventStatus.PUBLISHED,
        "Conference without date": EventStatus.PENDING,
    }


async def test_second_visit_without_change_writes_nothing(site, visit, make_source, rows):
    site.put("a")
    source = await make_source(is_trusted=True)
    await visit(source)
    await visit(source)
    assert len(await rows(Event)) == 1
    assert await rows(EventChange) == []


async def test_trusted_change_is_applied_and_recorded(site, visit, make_source, rows):
    site.put("a")
    source = await make_source(is_trusted=True)
    await visit(source)
    site.put("a", startDate=when(40))
    await visit(source)
    [event], [change] = await rows(Event), await rows(EventChange)
    assert (change.field, change.status) == ("starts_at", ChangeStatus.APPLIED)
    assert event.starts_at > datetime.now(UTC) + timedelta(days=39)


async def test_untrusted_date_change_waits_but_description_passes(
    site, visit, make_source, rows, session
):
    site.put("a", description="v1")
    source = await make_source()
    await visit(source)
    event = await session.scalar(select(Event))
    event.status = EventStatus.PUBLISHED
    await session.commit()
    before = event.starts_at

    site.put("a", description="v2", startDate=when(40))
    await visit(source)
    [event] = await rows(Event)
    assert (event.description, event.starts_at) == ("v2", before)
    assert {c.field: c.status for c in await rows(EventChange)} == {
        "description": ChangeStatus.APPLIED,
        "starts_at": ChangeStatus.PENDING,
    }


async def test_manual_correction_survives_next_visit(site, visit, make_source, rows, session):
    site.put("a")
    source = await make_source(is_trusted=True)
    await visit(source)
    event = await session.scalar(select(Event))
    event.city = "Bab Ezzouar"
    await session.commit()
    await visit(source)
    assert (await rows(Event))[0].city == "Bab Ezzouar"


async def test_vanished_field_keeps_old_value(site, visit, make_source, rows):
    site.put("a", description="utile")
    source = await make_source(is_trusted=True)
    await visit(source)
    site.put("a")
    await visit(source)
    assert (await rows(Event))[0].description == "utile"
    assert await rows(EventChange) == []


async def test_same_event_from_two_sources_is_one_event(site, visit, make_source, rows):
    site.put("a")
    await visit(await make_source(is_trusted=True))
    await visit(await make_source("https://other.test/", is_trusted=True))
    assert len(await rows(Event)) == 1


async def test_similar_event_is_flagged_for_moderation(site, visit, make_source, rows):
    site.put("a", name="Hackathon Alger 2030")
    await visit(await make_source(is_trusted=True))
    site.events.clear()
    site.put("z", name="Hackathon d'Alger 2030")
    await visit(await make_source("https://other.test/", is_trusted=True))
    first, second = await rows(Event)
    assert second.status == EventStatus.PENDING
    assert second.possible_duplicate_of == first.id


async def test_cancellation(site, visit, make_source, rows):
    site.put("a")
    source = await make_source(is_trusted=True)
    await visit(source)
    site.put("a", eventStatus="https://schema.org/EventCancelled")
    await visit(source)
    assert (await rows(Event))[0].status == EventStatus.CANCELLED


async def test_vanished_page_becomes_to_confirm_then_comes_back(site, visit, make_source, rows):
    site.put("a")
    site.put("b", name="Another workshop")
    source = await make_source(is_trusted=True)
    await visit(source)
    del site.events["a"]
    await visit(source)
    assert (await rows(Event))[0].status == EventStatus.PUBLISHED  # one absence is not enough
    await visit(source)
    assert {e.title: e.status for e in await rows(Event)} == {
        "Hackathon Alger": EventStatus.TO_CONFIRM,
        "Another workshop": EventStatus.PUBLISHED,
    }
    site.put("a")
    await visit(source)
    assert all(e.status == EventStatus.PUBLISHED for e in await rows(Event))


async def test_unlisted_event_is_checked_directly(site, visit, make_source, rows):
    site.put("a")
    site.put("b", name="Another workshop")
    source = await make_source(is_trusted=True)
    await visit(source)
    site.listed = {"b"}
    for _ in range(3):
        await visit(source)
    assert all(e.status == EventStatus.PUBLISHED for e in await rows(Event))


async def test_empty_site_is_a_failure_not_a_disappearance(site, visit, make_source, rows):
    site.put("a")
    source = await make_source(is_trusted=True)
    await visit(source)
    await visit(source, lambda r: httpx.Response(404 if "robots" in r.url.path else 200))
    [saved] = await rows(Source)
    assert saved.consecutive_failures == 1
    assert (await rows(Event))[0].status == EventStatus.PUBLISHED


async def test_source_with_only_past_events_is_healthy(site, visit, make_source, rows):
    site.put("a", startDate=when(-20))
    source = await make_source()
    await visit(source)
    await visit(source)
    [saved] = await rows(Source)
    assert (saved.consecutive_failures, saved.last_event_count) == (0, 1)


async def test_source_is_paused_after_repeated_failures(site, visit, make_source, rows):
    site.down = True
    source = await make_source()
    for _ in range(5):
        await visit(source)
    [saved] = await rows(Source)
    assert not saved.is_active
    assert saved.last_error


def test_interval_adapts():
    assert next_interval(24, changed=True, event_soon=False) == 12
    assert next_interval(24, changed=False, event_soon=False) == 36
    assert next_interval(150, changed=False, event_soon=False) == 168
    assert next_interval(168, changed=False, event_soon=True) == 6


async def test_default_us_country_is_replaced_by_the_club_country(site, visit, make_source, rows):
    place = {"@type": "Place", "address": {"addressCountry": "US", "addressLocality": "Sétif"}}
    site.put("a", location=place)
    await visit(await make_source())
    [event] = await rows(Event)
    assert (event.city, event.country_code) == ("Sétif", "DZ")


async def test_event_already_over_is_not_imported(site, visit, make_source, rows):
    site.put("old", startDate=when(-30))
    site.put("bientot")
    await visit(await make_source())
    [event] = await rows(Event)
    assert event.starts_at > datetime.now(UTC)


@pytest.mark.parametrize(
    ("other", "flagged"),
    [
        ("Algeria Mobile Summit 2027 — Shaping the Future of Mobile in Algeria", True),
        ("Algeria Mobile Developers Day, une autre journee pour les developpeurs", False),
    ],
)
async def test_subtitle_does_not_hide_a_duplicate(site, visit, make_source, rows, other, flagged):
    site.put("a", name="Algeria Mobile Summit 2027")
    await visit(await make_source())
    del site.events["a"]
    site.put("b", name=other)
    await visit(await make_source(f"{BASE}/?other"))
    first, second = await rows(Event)
    assert second.possible_duplicate_of == (first.id if flagged else None)
