from types import SimpleNamespace

import pytest

from app.config import settings
from app.services import imports, poster
from app.services.poster import PosterReading

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20
EMPTY = dict.fromkeys(PosterReading.model_fields)
READING = EMPTY | {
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
    "doubts": ["Annee non ecrite"],
}


@pytest.fixture
def model(monkeypatch):
    """Remplace l'appel au modele et garde ce qui lui est envoye."""
    state = SimpleNamespace(reading=dict(READING), status="completed", request=None)

    async def create(**kwargs):
        state.request = kwargs
        return SimpleNamespace(
            status=state.status, output_text=PosterReading(**state.reading).model_dump_json()
        )

    client = SimpleNamespace(aio=SimpleNamespace(interactions=SimpleNamespace(create=create)))
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "cle")
    monkeypatch.setattr(poster, "_client", lambda: client)
    return state


@pytest.fixture
def admin(api, monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_API_KEY", "cle-de-test")
    api.headers["X-Admin-Key"] = "cle-de-test"
    return api


@pytest.fixture
def page(monkeypatch):
    def _page(html: str) -> None:
        async def fetch(url: str) -> tuple[str, str]:
            return url, html

        monkeypatch.setattr(imports, "_fetch", fetch)

    return _page


async def send(admin, data: bytes = PNG, **form):
    return await admin.post("/admin/import/poster", files={"image": ("a.png", data)}, data=form)


async def test_poster_becomes_pending_event(admin, model):
    response = await send(admin, caption="Inscrivez-vous", source_url="https://insta.test/p/1")
    assert response.status_code == 201, response.text
    event = response.json()["event"]
    assert event["status"] == "pending"
    assert event["starts_at"] == "2030-03-14T08:00:00Z"
    assert (event["is_free"], float(event["price"]), event["currency"]) == (False, 500, "DZD")
    assert event["registration_url"] == "https://forms.gle/abc"
    assert [t["slug"] for t in event["tags"]] == ["ai"]
    assert event["source_url"] == "https://insta.test/p/1"
    assert response.json()["doubts"] == ["Annee non ecrite"]
    image, caption, _ = model.request["input"]
    assert image["mime_type"] == "image/png"
    assert "Inscrivez-vous" in caption["text"]


async def test_same_poster_twice_is_flagged(admin, model):
    first = (await send(admin)).json()["event"]
    second = (await send(admin)).json()["event"]
    assert second["possible_duplicate_of"] == first["id"]


async def test_non_tech_poster_is_refused(admin, model):
    model.reading["is_tech_event"] = False
    assert (await send(admin)).status_code == 400
    assert (await admin.get("/admin/events")).json() == []


async def test_unusable_answer_creates_nothing(admin, model):
    model.status = "incomplete"
    assert (await send(admin)).status_code == 503
    assert (await admin.get("/admin/events")).json() == []


async def test_bad_files_never_reach_the_model(admin, model):
    assert (await send(admin, b"<svg/>")).status_code == 400
    assert (await send(admin, PNG + b"0" * 5 * 1024 * 1024)).status_code == 413
    assert model.request is None


async def test_without_api_key(admin, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    assert (await send(admin)).status_code == 503


async def test_import_is_admin_only(api, model):
    assert (await send(api)).status_code == 403


async def test_link_with_structured_data_skips_the_model(admin, model, page):
    page(
        '<script type="application/ld+json">'
        '{"@type":"Event","name":"DevFest","startDate":"2030-01-01"}</script>'
    )
    response = await admin.post("/admin/import/link", json={"url": "https://club.test/a"})
    assert response.json()["event"]["title"] == "DevFest"
    assert model.request is None


async def test_plain_link_is_read_without_scripts(admin, model, page):
    page("<p>Hackathon le 14 mars</p><script>secret()</script>")
    response = await admin.post("/admin/import/link", json={"url": "https://club.test/a"})
    assert response.status_code == 201, response.text
    sent = model.request["input"][0]["text"]
    assert "14 mars" in sent and "secret" not in sent
