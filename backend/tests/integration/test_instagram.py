import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import httpx
import pytest
from sqlalchemy import select

from app.config import settings
from app.exceptions import BadRequest, ServiceUnavailable
from app.models import Event, EventStatus, SeenPost, Source
from app.services import admin, poster
from app.services.collect import instagram
from app.services.poster import PosterReading
from tests.integration.conftest import when

URL = "https://www.instagram.com/shellmates/"
JPEG = b"\xff\xd8\xff" + b"0" * 20


def post(id_: str, **fields) -> dict:
    return {
        "id": id_,
        "caption": f"caption {id_}",
        "media_type": "IMAGE",
        "media_url": f"https://scontent.cdninstagram.com/{id_}.jpg",
        "permalink": f"https://www.instagram.com/p/{id_}/",
        "timestamp": when(-2),
    } | fields


def reading(**fields) -> PosterReading:
    base = dict.fromkeys(PosterReading.model_fields) | {
        "is_tech_event": True,
        "title": "Hack.INI",
        "type": "ctf",
        "starts_at": when(20)[:16],
        "tags": ["security"],
        "doubts": ["Unreadable place"],
    }
    return PosterReading(**(base | fields))


@pytest.fixture
def meta(monkeypatch):
    """Fake Meta and fake model: `posts` is the profile, `readings` what the model reads."""
    state = SimpleNamespace(posts=[], readings={}, calls=[], asked=[], error=None)
    monkeypatch.setattr(settings, "INSTAGRAM_USER_ID", "17")
    monkeypatch.setattr(settings, "INSTAGRAM_ACCESS_TOKEN", "secret-token")

    def handler(request: httpx.Request) -> httpx.Response:
        state.calls.append(request)
        if request.url.host != "graph.facebook.com":
            return httpx.Response(200, content=JPEG)
        if state.error:
            body = {"error": {"code": state.error, "message": "secret-token refused"}}
            return httpx.Response(400, json=body)
        return httpx.Response(200, json={"business_discovery": {"media": {"data": state.posts}}})

    async def ask(content, tag_slugs, published=None):
        caption = content[-1]["text"]
        state.asked.append((caption, content[0]["type"], published))
        for id_, answer in state.readings.items():
            if f"caption {id_}\n" in caption:
                if isinstance(answer, Exception):
                    raise answer
                return answer
        return reading()

    monkeypatch.setattr(poster, "_ask", ask)
    state.handler = handler
    return state


@pytest.fixture
async def club(make_source):
    return await make_source(URL, kind="instagram", follow_links=None, organizer_name="Shellmates")


async def test_poster_becomes_an_event_to_moderate(meta, visit, club, rows, session):
    club.is_trusted = True
    await session.commit()
    meta.posts = [post("1")]
    await visit(club, meta.handler)
    [event] = await rows(Event)
    # Same trusted source: a reading by a model must be checked.
    assert (event.title, event.status) == ("Hack.INI", EventStatus.PENDING)
    assert (event.organizer_name, event.country_code) == ("Shellmates", "DZ")
    assert event.source_url == "https://www.instagram.com/p/1/"
    assert await admin.event_doubts(session, event.id) == ["Unreadable place"]
    [(_, kind, published)] = meta.asked
    assert kind == "image"
    assert published < datetime.now(UTC) - timedelta(days=1)  # date of the post, not today


async def test_token_only_goes_to_meta_and_never_in_the_address(meta, visit, club):
    meta.posts = [post("1")]
    await visit(club, meta.handler)
    api, image = meta.calls
    assert api.headers["authorization"] == "Bearer secret-token"
    assert "secret-token" not in str(api.url)
    assert "username(shellmates)" in api.url.params["fields"]
    assert "authorization" not in image.headers


async def test_each_post_is_read_once(meta, visit, club, rows):
    meta.posts = [post("1"), post("2")]
    meta.readings["2"] = reading(is_tech_event=False, title=None)
    await visit(club, meta.handler)
    await visit(club, meta.handler)
    assert len(meta.asked) == 2
    assert {p.key for p in await rows(SeenPost)} == {"1", "2"}
    assert len(await rows(Event)) == 1


async def test_post_leaving_the_profile_is_not_a_cancellation(meta, visit, club, rows, session):
    meta.posts = [post("1")]
    await visit(club, meta.handler)
    event = await session.scalar(select(Event))
    event.status = EventStatus.PUBLISHED
    await session.commit()
    meta.posts = []
    for _ in range(3):
        await visit(club, meta.handler)
    [event], [source] = await rows(Event), await rows(Source)
    assert (event.status, source.consecutive_failures) == (EventStatus.PUBLISHED, 0)


async def test_old_posts_and_extra_posts_wait(meta, visit, club):
    meta.posts = [post(str(i)) for i in range(7)] + [post("old", timestamp=when(-90))]
    await visit(club, meta.handler)
    assert len(meta.asked) == instagram.READS_PER_VISIT
    await visit(club, meta.handler)
    await visit(club, meta.handler)
    assert len(meta.asked) == 7


async def test_video_without_image_is_read_from_its_caption(meta, visit, club):
    meta.posts = [post("1", media_type="VIDEO"), post("2", media_url="https://evil.test/x.jpg")]
    await visit(club, meta.handler)
    assert [kind for _, kind, _ in meta.asked] == ["text", "text"]
    assert {c.url.host for c in meta.calls} == {"graph.facebook.com"}


async def test_quota_keeps_what_was_read(meta, visit, club, rows):
    meta.posts = [post("1"), post("2")]
    meta.readings["2"] = ServiceUnavailable("Quota")
    await visit(club, meta.handler)
    assert [p.key for p in await rows(SeenPost)] == ["1"]
    assert len(await rows(Event)) == 1


@pytest.mark.parametrize(("code", "failures"), [(190, 0), (110, 1)])
async def test_expired_token_does_not_blame_the_club(meta, visit, club, rows, code, failures):
    meta.error = code
    await visit(club, meta.handler)
    [source] = await rows(Source)
    assert source.consecutive_failures == failures
    assert source.is_active
    assert str(code) in source.last_error
    assert "secret-token" not in json.dumps(source.last_error)


@pytest.mark.parametrize(
    "url",
    ["https://evil.test/a/", "https://www.instagram.com/p/abc/", "https://instagram.com/a){id}/"],
)
def test_bad_profile_address(url):
    with pytest.raises(BadRequest):
        instagram.username(url)
