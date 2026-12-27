from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.config import settings
from app.models import User, UserSession

ACCOUNT = {"email": "Amina@Example.com", "password": "password123", "full_name": "Amina"}
LOGIN = {"email": "amina@example.com", "password": "password123"}


@pytest.fixture
async def user(api):
    response = await api.post("/auth/register", json=ACCOUNT)
    assert response.status_code == 201, response.text
    return response.json()


async def status(api, path="/auth/me") -> int:
    return (await api.get(path)).status_code


async def test_register_logs_in_and_hides_the_password(api, user, session):
    me = (await api.get("/auth/me")).json()
    assert me["email"] == "amina@example.com"
    assert "password" not in str(me)
    saved = await session.scalar(select(User))
    assert saved.password_hash.startswith("$argon2id$")


async def test_cookies_are_not_readable_by_scripts(api):
    response = await api.post("/auth/register", json=ACCOUNT)
    cookies = response.headers.get_list("set-cookie")
    assert len(cookies) == 2
    assert all("HttpOnly" in c and "SameSite=lax" in c for c in cookies)


async def test_duplicate_email(api, user):
    assert (await api.post("/auth/register", json=ACCOUNT)).status_code == 409


@pytest.mark.parametrize(
    "bad", [{"email": "x"}, {"password": "court"}, {"full_name": "  "}, {"country_code": "XX"}]
)
async def test_invalid_registration(api, bad):
    assert (await api.post("/auth/register", json=ACCOUNT | bad)).status_code in (400, 422)


async def test_login_errors_do_not_reveal_accounts(api, user):
    wrong = await api.post("/auth/login", json=LOGIN | {"password": "wrong-password"})
    unknown = await api.post("/auth/login", json=LOGIN | {"email": "other@example.com"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


async def test_login_is_rate_limited(api, user):
    bad = LOGIN | {"password": "wrong-password"}
    codes = [(await api.post("/auth/login", json=bad)).status_code for _ in range(11)]
    assert codes == [401] * 10 + [429]
    assert (await api.post("/auth/login", json=LOGIN)).status_code == 429


async def test_logout_really_invalidates_the_token(api, user):
    stolen = dict(api.cookies)
    assert (await api.post("/auth/logout")).status_code == 204
    assert await status(api) == 401
    api.cookies.update(stolen)
    assert await status(api) == 401
    assert (await api.post("/auth/refresh")).status_code == 401


async def test_refresh_rotates_the_token(api, user):
    old = api.cookies["refresh_token"]
    assert (await api.post("/auth/refresh")).status_code == 204
    assert api.cookies["refresh_token"] != old
    assert await status(api) == 200


async def test_two_tabs_can_refresh_together(api, user):
    old = api.cookies["refresh_token"]
    await api.post("/auth/refresh")
    new = api.cookies["refresh_token"]
    api.cookies.clear()
    api.cookies.set("refresh_token", old)
    assert (await api.post("/auth/refresh")).status_code == 204
    api.cookies.clear()
    api.cookies.set("refresh_token", new)
    assert (await api.post("/auth/refresh")).status_code == 204


async def test_reused_refresh_token_closes_the_session(api, user, session):
    old = api.cookies["refresh_token"]
    await api.post("/auth/refresh")
    row = await session.scalar(select(UserSession))
    row.rotated_at = datetime.now(UTC) - timedelta(minutes=5)
    await session.commit()
    api.cookies.delete("refresh_token")
    api.cookies.set("refresh_token", old)
    assert (await api.post("/auth/refresh")).status_code == 401
    assert await status(api) == 401


async def test_refresh_token_is_not_an_access_token(api, user):
    refresh = api.cookies["refresh_token"]
    api.cookies.clear()
    api.cookies.set("access_token", refresh)
    assert await status(api) == 401


async def test_password_change_disconnects_other_devices(api, user):
    other = dict(api.cookies)
    api.cookies.clear()
    await api.post("/auth/login", json=LOGIN)
    body = {"current_password": "wrong", "new_password": "new-password"}
    assert (await api.post("/auth/password", json=body)).status_code == 403
    body["current_password"] = LOGIN["password"]
    assert (await api.post("/auth/password", json=body)).status_code == 204
    assert await status(api) == 200
    api.cookies.clear()
    api.cookies.update(other)
    assert await status(api) == 401


async def test_profile_and_account_deletion(api, user, session):
    patched = await api.patch("/auth/me", json={"country_code": "DZ"})
    assert (patched.json()["country_code"], patched.json()["full_name"]) == ("DZ", "Amina")
    assert (await api.post("/auth/me/delete", json={"password": "wrong"})).status_code == 403
    body = {"password": LOGIN["password"]}
    assert (await api.post("/auth/me/delete", json=body)).status_code == 204
    assert await session.scalar(select(User)) is None
    assert await session.scalar(select(UserSession)) is None


async def test_foreign_site_cannot_act_for_the_user(api, user):
    evil = await api.post("/auth/logout", headers={"origin": "https://evil.test"})
    assert evil.status_code == 403
    assert await status(api) == 200
    own = await api.post("/auth/logout", headers={"origin": settings.allowed_origins_list[0]})
    assert own.status_code == 204
