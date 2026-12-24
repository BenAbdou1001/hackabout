import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from app import cli
from app.config import settings
from app.models import ChangeStatus, Event, EventChange, EventStatus, Source

SOON = datetime.now(UTC) + timedelta(days=10)
ADD = ["source-add", "https://gdg.test/alger/", "--name", "GDG Alger", "--country", "dz"]


@pytest.fixture
def run(session_factory, monkeypatch, capsys):
    monkeypatch.setattr(cli, "SessionLocal", session_factory)

    async def _run(*argv: str) -> tuple[int, str]:
        code = await cli.main(list(argv))
        output = capsys.readouterr()
        return code, output.out + output.err

    return _run


@pytest.fixture
async def event(session):
    event = Event(title="Hack", country_code="DZ", starts_at=SOON)
    session.add(event)
    await session.commit()
    return event


async def test_no_admin_route_is_exposed(api):
    paths = (await api.get("/openapi.json")).json()["paths"]
    assert paths
    assert not [p for p in paths if "admin" in p or "import" in p]
    assert set(paths["/events"]) == {"get"}


async def test_source_lifecycle(run):
    code, out = await run(*ADD)
    assert code == 0, out
    id_ = out[:8]
    assert "[active, moderee]" in out
    code, out = await run(*ADD)
    assert (code, "existe deja" in out) == (1, True)
    assert "fiable" in (await run("source-set", id_, "trust"))[1]
    assert "EN PAUSE" in (await run("source-set", id_, "pause"))[1]
    assert (await run("source-check", id_))[0] == 1
    assert "[active, fiable]" in (await run("source-set", id_, "resume"))[1]
    assert (await run("source-check", id_))[0] == 0
    assert "1 source(s)" in (await run("sources"))[1]


@pytest.mark.parametrize("bad", [["--country", "XX"], ["--name", ""]])
async def test_invalid_source_is_refused(run, bad):
    code, out = await run(*ADD, *bad)
    assert (code, "Erreur" in out) == (1, True)
    assert "0 source(s)" in (await run("sources"))[1]


async def test_approve_makes_event_public(run, api, event):
    assert "Hack" in (await run("events"))[1]
    assert (await api.get("/events")).json()["total"] == 0
    assert (await run("approve", str(event.id)[:8]))[0] == 0
    assert (await api.get("/events")).json()["total"] == 1


async def test_event_without_date_cannot_be_published(run, session, event):
    event.starts_at = None
    await session.commit()
    code, out = await run("approve", str(event.id))
    assert (code, "sans date" in out) == (1, True)


async def test_reject(run, session, event):
    assert (await run("reject", str(event.id)))[0] == 0
    await session.refresh(event)
    assert event.status == EventStatus.REJECTED


@pytest.mark.parametrize("bad", ["%%%%", "abc", "00000000"])
async def test_wrong_id_changes_nothing(run, session, event, bad):
    if str(event.id).startswith(bad):
        pytest.skip("identifiant tire au hasard")
    assert (await run("approve", bad))[0] == 1
    await session.refresh(event)
    assert event.status == EventStatus.PENDING


async def test_ambiguous_id_is_refused(run, session):
    ids = ["aaaaaaaa-0000-4000-8000-000000000001", "aaaaaaaa-0000-4000-8000-000000000002"]
    session.add_all(Event(id=uuid.UUID(i), title="X", starts_at=SOON) for i in ids)
    await session.commit()
    code, out = await run("approve", "aaaaaaaa")
    assert (code, "Plusieurs" in out) == (1, True)
    assert (await run("approve", ids[0]))[0] == 0


async def test_change_is_applied_with_its_type(run, session, event):
    event.status = EventStatus.PUBLISHED
    change = EventChange(
        event_id=event.id,
        field="starts_at",
        new_value="2030-05-01T09:00:00Z",
        status=ChangeStatus.PENDING,
    )
    session.add(change)
    await session.commit()
    assert "starts_at" in (await run("changes"))[1]
    assert (await run("change", str(change.id), "approve"))[0] == 0
    assert (await run("change", str(change.id), "approve"))[0] == 1
    await session.refresh(event)
    assert event.starts_at == datetime(2030, 5, 1, 9, tzinfo=UTC)


async def test_merge_duplicate(run, session, event):
    other = Event(title="Hack !", starts_at=SOON)
    session.add(other)
    await session.commit()
    assert (await run("merge", str(other.id), str(event.id)))[0] == 0
    assert "1 event(s)" in (await run("events"))[1]


async def test_site_text_cannot_control_the_terminal(run, session, event):
    event.title = "Hack\x1b[2J\u202e piege"
    await session.commit()
    for command in (["events"], ["show", str(event.id)]):
        out = (await run(*command))[1]
        assert "piege" in out
        assert "\x1b" not in out and "\u202e" not in out


async def test_poster_file_checks(run, tmp_path):
    assert (await run("poster", str(tmp_path / "absente.png")))[0] == 1
    big = tmp_path / "grosse.png"
    big.write_bytes(b"\x89PNG\r\n\x1a\n" + b"0" * 5 * 1024 * 1024)
    code, out = await run("poster", str(big))
    assert (code, "5 Mo" in out) == (1, True)


async def test_edit_feature_and_errors(run, session, event):
    id_ = str(event.id)
    assert (await run("edit", id_, "city", "Oran"))[0] == 0
    assert (await run("edit", id_, "starts_at", "2030-03-14T09:00"))[0] == 0
    assert (await run("feature", id_, "on"))[0] == 0
    await session.refresh(event)
    assert (event.city, event.is_featured) == ("Oran", True)
    assert event.starts_at == datetime(2030, 3, 14, 8, tzinfo=UTC)
    for field, value in (("id", "x"), ("starts_at", "demain"), ("title", ""), ("type", "fete")):
        assert (await run("edit", id_, field, value))[0] == 1, field
    assert "0 signalement(s)" in (await run("reports"))[1]


async def test_club_list_is_added_once_and_only_with_the_keys(run, rows, monkeypatch):
    file = str(Path(__file__).parents[3] / "sources" / "instagram-dz.csv")
    keys = ("INSTAGRAM_USER_ID", "INSTAGRAM_ACCESS_TOKEN", "GEMINI_API_KEY")
    for key in keys:
        monkeypatch.setattr(settings, key, "")
    code, out = await run("sources-import", file)
    assert (code, "INSTAGRAM_USER_ID" in out) == (1, True)
    assert not await rows(Source)
    for key in keys:
        monkeypatch.setattr(settings, key, "x")
    assert "25 source(s) ajoutee(s), 0 deja" in (await run("sources-import", file))[1]
    assert "0 source(s) ajoutee(s), 25 deja" in (await run("sources-import", file))[1]
    sources = await rows(Source)
    assert {(s.kind, s.country_code, s.is_trusted) for s in sources} == {("instagram", "DZ", False)}


async def test_checked_events_are_published_once(run, rows):
    file = str(Path(__file__).parents[3] / "sources" / "events-verifies.csv")
    code, out = await run("events-import", file)
    assert code == 0, out
    events = {e.title: e for e in await rows(Event)}
    assert {e.status for e in events.values()} == {EventStatus.PUBLISHED}
    assert events["VivaTech 2027"].starts_at == datetime(2027, 6, 16, tzinfo=UTC)
    assert "0 event(s) publie(s)" in (await run("events-import", file))[1]
