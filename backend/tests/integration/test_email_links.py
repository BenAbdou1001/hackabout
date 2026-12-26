import re
import smtplib

import pytest

from app.config import settings
from app.services import mail

ACCOUNT = {"email": "amina@example.com", "password": "password123", "full_name": "Go to evil.test"}
OTHER = ACCOUNT | {"email": "bilal@example.com"}
NEW = "newpassword1"


@pytest.fixture
def outbox(monkeypatch):
    sent = []

    async def send(to, subject, body):
        sent.append((to, body))

    monkeypatch.setattr(mail, "send", send)
    return sent


def token(outbox) -> str:
    return re.search(r"#token=(\S+)", outbox[-1][1]).group(1)


async def post(api, path, **body) -> int:
    return (await api.post(f"/auth{path}", json=body)).status_code


@pytest.fixture
async def user(api, outbox):
    assert await post(api, "/register", **ACCOUNT) == 201


async def test_verify_email(api, user, outbox):
    [(to, body)] = outbox
    assert to == ACCOUNT["email"]
    assert "evil.test" not in body  # the name entered could be used to trick someone
    assert (await api.get("/auth/me")).json()["email_verified"] is False
    response = await api.post("/auth/verify-email", json={"token": token(outbox)})
    assert response.json()["email_verified"] is True
    assert await post(api, "/verify-email/send") == 204
    assert len(outbox) == 1  # already verified: nothing to send again


async def test_verification_needs_the_right_account(api, user, outbox):
    link = token(outbox)
    api.cookies.clear()
    assert await post(api, "/verify-email", token=link) == 401
    await post(api, "/register", **OTHER)
    assert await post(api, "/verify-email", token=link) == 400


async def test_reset_password_once_and_disconnect_everywhere(api, user, outbox):
    assert await post(api, "/password/forgot", email="Amina@Example.com") == 204
    link = token(outbox)
    assert await post(api, "/password/reset", token=link, new_password=NEW) == 204
    assert (await api.get("/auth/me")).status_code == 401
    assert await post(api, "/password/reset", token=link, new_password="encoreunautre") == 400
    assert await post(api, "/login", email=ACCOUNT["email"], password="password123") == 401
    assert await post(api, "/login", email=ACCOUNT["email"], password=NEW) == 200
    assert (await api.get("/auth/me")).json()["email_verified"] is True


async def test_forgot_does_not_reveal_accounts(api, user, outbox):
    assert await post(api, "/password/forgot", email="unknown@example.com") == 204
    assert len(outbox) == 1  # only the sign-up email


async def test_links_are_not_interchangeable(api, user, outbox):
    verify = token(outbox)
    access = api.cookies["access_token"]
    for bad in (verify, access, "x"):
        assert await post(api, "/password/reset", token=bad, new_password=NEW) == 400
    await post(api, "/password/forgot", email=ACCOUNT["email"])
    assert await post(api, "/verify-email", token=token(outbox)) == 400


async def test_mailbox_cannot_be_flooded(api, user, outbox):
    codes = [await post(api, "/password/forgot", email=ACCOUNT["email"]) for _ in range(4)]
    assert codes == [204, 204, 204, 429]


async def test_mail_failure_is_silent(api, monkeypatch, caplog):
    def broken(message):
        raise smtplib.SMTPRecipientsRefused({message["To"]: (550, b"no")})

    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.test")
    monkeypatch.setattr(settings, "MAIL_FROM", "Hackabout <contact@hackabout.test>")
    monkeypatch.setattr(mail, "_send", broken)
    assert await post(api, "/register", **ACCOUNT) == 201
    assert "Email not sent" in caplog.text
    assert ACCOUNT["email"] not in caplog.text


async def test_production_never_logs_the_link(monkeypatch, caplog):
    monkeypatch.setattr(settings, "SMTP_HOST", "")
    monkeypatch.setattr(settings, "ENV", "production")
    await mail.send("a@example.com", "Subject", "https://site.test/#token=secret")
    assert "secret" not in caplog.text
