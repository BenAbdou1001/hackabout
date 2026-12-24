from datetime import UTC, datetime
from types import SimpleNamespace

import pytest
from sqlalchemy import func, select

from app.config import settings
from app.exceptions import BadRequest, ServiceUnavailable
from app.models import Event, EventStatus
from app.services import imports, poster
from app.services.poster import PosterReading

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20
READING = dict.fromkeys(PosterReading.model_fields) | {
    "is_tech_event": True,
    "title": "هاكاثون الجزائر",
    "type": "hackathon",
    "starts_at": "2030-03-14T09:00",
    "country": "DZ",
    "city": "Alger",
    "price": 500,
    "currency": "dzd",
    "registration_url": "forms.gle/abc",
    "tags": ["ai", "tag-invente"],
    "doubts": ["Year not written"],
}


@pytest.fixture
def model(monkeypatch):
    """Replace the call to the model and keep what is sent to it."""
    state = SimpleNamespace(reading=dict(READING), status="completed", request=None)

    async def create(**kwargs):
        state.request = kwargs
        return SimpleNamespace(
            status=state.status, output_text=PosterReading(**state.reading).model_dump_json()
        )

    client = SimpleNamespace(aio=SimpleNamespace(interactions=SimpleNamespace(create=create)))
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "key")
    monkeypatch.setattr(poster, "_client", lambda: client)
    return state


@pytest.fixture
def page(monkeypatch):
    def _page(html: str) -> None:
        async def fetch(url: str) -> tuple[str, str]:
            return url, html

        monkeypatch.setattr(imports, "_fetch", fetch)

    return _page


async def count(session) -> int:
    return await session.scalar(select(func.count()).select_from(Event))


async def test_poster_becomes_pending_event(session, model):
    url = "https://insta.test/p/1"
    event, doubts = await imports.import_poster(session, PNG, "Inscrivez-vous", url)
    assert event.status == EventStatus.PENDING
    assert event.starts_at == datetime(2030, 3, 14, 8, tzinfo=UTC)
    assert (event.is_free, event.price, event.currency) == (False, 500, "DZD")
    assert event.registration_url == "https://forms.gle/abc"
    assert [t.slug for t in event.tags] == ["ai"]
    assert event.source_url == url
    assert doubts == ["Year not written"]
    image, caption, _ = model.request["input"]
    assert image["mime_type"] == "image/png"
    assert "Inscrivez-vous" in caption["text"]


async def test_same_poster_twice_is_flagged(session, model):
    first, _ = await imports.import_poster(session, PNG, None, None)
    second, _ = await imports.import_poster(session, PNG, None, None)
    assert second.possible_duplicate_of == first.id


async def test_non_tech_poster_is_refused(session, model):
    model.reading["is_tech_event"] = False
    with pytest.raises(BadRequest):
        await imports.import_poster(session, PNG, None, None)
    assert await count(session) == 0


async def test_unusable_answer_creates_nothing(session, model):
    model.status = "incomplete"
    with pytest.raises(ServiceUnavailable):
        await imports.import_poster(session, PNG, None, None)
    assert await count(session) == 0


async def test_non_image_never_reaches_the_model(session, model):
    with pytest.raises(BadRequest):
        await imports.import_poster(session, b"<svg/>", None, None)
    assert model.request is None


async def test_without_api_key(session, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    with pytest.raises(ServiceUnavailable, match="GEMINI_API_KEY"):
        await imports.import_poster(session, PNG, None, None)


async def test_link_with_structured_data_skips_the_model(session, model, page):
    page(
        '<script type="application/ld+json">'
        '{"@type":"Event","name":"DevFest","startDate":"2030-01-01"}</script>'
    )
    event, _ = await imports.import_link(session, "https://club.test/a")
    assert event.title == "DevFest"
    assert model.request is None


async def test_plain_link_is_read_without_scripts(session, model, page):
    page("<p>Hackathon le 14 mars</p><script>secret()</script>")
    await imports.import_link(session, "https://club.test/a")
    sent = model.request["input"][0]["text"]
    assert "14 mars" in sent and "secret" not in sent
