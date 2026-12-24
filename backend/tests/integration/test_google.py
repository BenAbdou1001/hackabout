import time
from urllib.parse import parse_qs, urlsplit

import jwt
import pytest
from sqlalchemy import select

from app.config import settings
from app.models import User
from app.services import google

ACCOUNT = {"email": "amina@example.com", "password": "motdepasse1", "full_name": "Amina"}


@pytest.fixture
def sign_in(api, monkeypatch):
    """Deroule la connexion avec un faux Google qui renvoie `claims`."""
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "client")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "secret")

    async def _sign_in(next_path: str = "/events", state: str | None = None, **claims):
        started = await api.get("/auth/google", params={"next": next_path})
        assert started.status_code == 302
        query = parse_qs(urlsplit(started.headers["location"]).query)
        identity = {
            "iss": "https://accounts.google.com",
            "aud": "client",
            "sub": "g-1",
            "exp": int(time.time()) + 60,
            "nonce": query["nonce"][0],
            "email": "Amina@example.com",
            "email_verified": True,
            "name": "Amina G",
        } | claims

        async def exchange(code: str, verifier: str) -> str:
            return jwt.encode(identity, "x" * 32, algorithm="HS256")

        monkeypatch.setattr(google, "exchange_code", exchange)
        params = {"code": "c", "state": state or query["state"][0]}
        return await api.get("/auth/google/callback", params=params)

    return _sign_in


async def test_new_account(api, sign_in):
    response = await sign_in()
    assert response.headers["location"] == f"{settings.FRONTEND_URL}/events"
    me = (await api.get("/auth/me")).json()
    assert (me["email"], me["full_name"], me["email_verified"]) == (
        "amina@example.com",
        "Amina G",
        True,
    )


async def test_second_sign_in_uses_the_same_account(sign_in, session):
    await sign_in()
    await sign_in(email="nouvelle@example.com")
    assert len(list(await session.scalars(select(User)))) == 1


async def test_google_owner_takes_back_an_unverified_account(api, sign_in):
    await api.post("/auth/register", json=ACCOUNT)
    intruder = dict(api.cookies)
    api.cookies.clear()
    await sign_in()
    assert (await api.get("/auth/me")).status_code == 200
    api.cookies.clear()
    login = {"email": ACCOUNT["email"], "password": ACCOUNT["password"]}
    assert (await api.post("/auth/login", json=login)).status_code == 401
    api.cookies.update(intruder)
    assert (await api.get("/auth/me")).status_code == 401


@pytest.mark.parametrize(
    "bad",
    [
        {"state": "autre"},
        {"nonce": "autre"},
        {"aud": "autre-client"},
        {"iss": "https://evil.test"},
        {"exp": 1},
        {"email_verified": False},
    ],
)
async def test_invalid_answers_are_refused(api, sign_in, session, bad):
    response = await sign_in(**bad)
    assert response.headers["location"].endswith("/login?error=google")
    assert (await api.get("/auth/me")).status_code == 401
    assert await session.scalar(select(User)) is None


async def test_cancelled_at_google(api):
    response = await api.get("/auth/google/callback", params={"error": "access_denied"})
    assert response.headers["location"].endswith("/login?error=google")


async def test_not_configured(api, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
    assert (await api.get("/auth/google")).status_code == 503


@pytest.mark.parametrize(
    "path", ["https://evil.test", "//evil.test", "/\\evil.test", "evil", "/\n/x"]
)
def test_redirect_stays_on_our_site(path):
    assert google.safe_path(path) == "/"
