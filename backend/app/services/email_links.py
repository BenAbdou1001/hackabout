"""Liens envoyes par email : verifier son adresse, choisir un nouveau mot de passe."""

import hashlib
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.dto.auth import PasswordReset
from app.exceptions import BadRequest
from app.models import User
from app.services import mail, rate_limit
from app.services.auth import ALGORITHM, close_all_sessions, hash_password

VERIFY_LIFETIME = timedelta(days=2)
RESET_LIFETIME = timedelta(hours=1)


def _token(user: User, kind: str, lifetime: timedelta, **claims: str) -> str:
    payload = {"type": kind, "sub": str(user.id), "exp": datetime.now(UTC) + lifetime} | claims
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=ALGORITHM)


def _read(token: str, kind: str) -> dict:
    try:
        claims = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[ALGORITHM],
            options={"require": ["exp", "sub", "type"]},
        )
    except jwt.InvalidTokenError as exc:
        raise BadRequest("This link is invalid or has expired") from exc
    if claims["type"] != kind:
        raise BadRequest("This link is invalid or has expired")
    return claims


def _password_mark(user: User) -> str:
    """Change avec le mot de passe : un lien deja utilise ne marche plus."""
    return hashlib.sha256((user.password_hash or "").encode()).hexdigest()


def _link(path: str, token: str) -> str:
    # Apres le # : le jeton n'arrive ni dans les journaux du serveur ni chez un site tiers.
    return f"{settings.FRONTEND_URL.rstrip('/')}{path}#token={token}"


# Les textes ne reprennent jamais le nom saisi : n'importe qui peut s'inscrire avec l'adresse
# d'un autre et y glisser son propre message.


async def send_verification(user: User) -> None:
    link = _link("/verify-email", _token(user, "verify", VERIFY_LIFETIME))
    await mail.send(
        user.email,
        "Confirm your email address",
        f"Welcome to HackGlobe!\n\nConfirm your address with this link, valid for 2 days:\n{link}"
        "\n\nIf you did not create an account, you can ignore this email.\n",
    )


async def resend_verification(session: AsyncSession, user: User) -> bool:
    if user.email_verified:
        return False
    await rate_limit.hit(session, "verify-mail", str(user.id), 3)
    return True


async def verify_email(session: AsyncSession, user: User, token: str) -> User:
    """Il faut aussi etre connecte : sinon, en cliquant, le vrai proprietaire de l'adresse
    validerait le compte qu'un autre a cree avec."""
    if _read(token, "verify")["sub"] != str(user.id):
        raise BadRequest("This link belongs to another account")
    user.email_verified = True
    await session.commit()
    return user


async def request_reset(session: AsyncSession, email: str, ip: str) -> User | None:
    await rate_limit.hit(session, "reset-ip", ip, 20)
    await rate_limit.hit(session, "reset-mail", email, 3)
    return await session.scalar(select(User).where(User.email == email))


async def send_reset(user: User) -> None:
    token = _token(user, "reset", RESET_LIFETIME, mark=_password_mark(user))
    await mail.send(
        user.email,
        "Choose a new password",
        "To choose a new HackGlobe password, open this link, valid for 1 hour:\n"
        f"{_link('/reset-password', token)}"
        "\n\nIf you did not ask for this, ignore this email: nothing changes.\n",
    )


async def reset_password(session: AsyncSession, data: PasswordReset, ip: str) -> None:
    await rate_limit.hit(session, "reset-use", ip, 20)
    claims = _read(data.token, "reset")
    password_hash = await hash_password(data.new_password)
    user = await session.scalar(
        select(User).where(User.id == uuid.UUID(claims["sub"])).with_for_update()
    )
    if user is None or claims.get("mark") != _password_mark(user):
        raise BadRequest("This link is invalid or has expired")
    user.password_hash = password_hash
    user.email_verified = True  # le lien est arrive dans sa boite
    await close_all_sessions(session, user.id)
    await session.commit()
