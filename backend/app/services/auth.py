import asyncio
import hashlib
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from sqlalchemy import delete, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.dto.auth import LoginIn, PasswordChange, ProfilePatch, RegisterIn
from app.exceptions import BadRequest, Conflict, Forbidden, Unauthorized
from app.models import Country, User, UserSession
from app.services import rate_limit

ALGORITHM = "HS256"
# Deux onglets peuvent renouveler en meme temps : l'ancien jeton reste tolere un instant.
ROTATION_GRACE = timedelta(seconds=30)

_hasher = PasswordHasher()
# Verifie quand l'email est inconnu, pour que le temps de reponse ne revele rien.
_DUMMY_HASH = _hasher.hash(secrets.token_hex(16))


@dataclass
class Tokens:
    access: str
    refresh: str | None  # None : le navigateur a deja recu le nouveau


async def hash_password(password: str) -> str:
    return await asyncio.to_thread(_hasher.hash, password)


async def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        await asyncio.to_thread(_hasher.verify, password_hash or _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return password_hash is not None


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _access_token(session_id: uuid.UUID) -> str:
    now = datetime.now(UTC)
    expires = now + timedelta(minutes=settings.ACCESS_TOKEN_MINUTES)
    claims = {"sid": str(session_id), "type": "access", "iat": now, "exp": expires}
    return jwt.encode(claims, settings.JWT_SECRET, algorithm=ALGORITHM)


async def open_session(session: AsyncSession, user: User) -> Tokens:
    now = datetime.now(UTC)
    refresh = secrets.token_urlsafe(32)
    row = UserSession(
        id=uuid.uuid4(),
        user_id=user.id,
        refresh_hash=_digest(refresh),
        rotated_at=now,
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_DAYS),
    )
    session.add(row)
    await session.commit()
    return Tokens(_access_token(row.id), refresh)


async def current_session(session: AsyncSession, token: str | None) -> UserSession:
    if not token:
        raise Unauthorized()
    try:
        claims = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[ALGORITHM],
            options={"require": ["exp", "sid", "type"]},
        )
        session_id = uuid.UUID(claims["sid"])
    except (jwt.InvalidTokenError, ValueError) as exc:
        raise Unauthorized() from exc
    if claims["type"] != "access":
        raise Unauthorized()
    row = await session.get(UserSession, session_id)
    if row is None or row.expires_at < datetime.now(UTC):
        raise Unauthorized()
    return row


async def refresh_session(session: AsyncSession, token: str | None) -> Tokens:
    if not token:
        raise Unauthorized()
    digest, now = _digest(token), datetime.now(UTC)
    row = await session.scalar(
        select(UserSession)
        .where(or_(UserSession.refresh_hash == digest, UserSession.previous_hash == digest))
        .with_for_update(of=UserSession)
    )
    if row is None or row.expires_at < now:
        raise Unauthorized()
    if row.refresh_hash != digest:
        if now - row.rotated_at <= ROTATION_GRACE:
            return Tokens(_access_token(row.id), None)
        # Un jeton deja echange revient : il a pu etre vole, on ferme la session.
        await session.delete(row)
        await session.commit()
        raise Unauthorized()
    refresh = secrets.token_urlsafe(32)
    row.previous_hash, row.refresh_hash = digest, _digest(refresh)
    row.rotated_at = now
    row.expires_at = now + timedelta(days=settings.REFRESH_TOKEN_DAYS)
    await session.commit()
    return Tokens(_access_token(row.id), refresh)


async def close_session(session: AsyncSession, access: str | None, refresh: str | None) -> None:
    """Marche aussi quand le jeton d'acces a expire, grace au jeton de renouvellement."""
    try:
        row = await current_session(session, access)
        await session.execute(delete(UserSession).where(UserSession.id == row.id))
    except Unauthorized:
        if refresh:
            digest = _digest(refresh)
            await session.execute(
                delete(UserSession).where(
                    or_(UserSession.refresh_hash == digest, UserSession.previous_hash == digest)
                )
            )
    await session.commit()


async def close_all_sessions(
    session: AsyncSession, user_id: uuid.UUID, keep: uuid.UUID | None = None
) -> None:
    query = delete(UserSession).where(UserSession.user_id == user_id)
    if keep:
        query = query.where(UserSession.id != keep)
    await session.execute(query)


async def _check_country(session: AsyncSession, code: str | None) -> None:
    if code and await session.get(Country, code) is None:
        raise BadRequest("Unknown country")


async def register(session: AsyncSession, data: RegisterIn, ip: str) -> tuple[User, Tokens]:
    await rate_limit.hit(session, "register", ip, 20)
    await _check_country(session, data.country_code)
    user = User(
        email=data.email,
        password_hash=await hash_password(data.password),
        full_name=data.full_name,
        country_code=data.country_code,
    )
    session.add(user)
    try:
        await session.flush()
    except IntegrityError as exc:
        raise Conflict("An account already exists with this email") from exc
    return user, await open_session(session, user)


async def login(session: AsyncSession, data: LoginIn, ip: str) -> tuple[User, Tokens]:
    # Limite par couple email + adresse, pour qu'un tiers ne puisse pas bloquer un compte.
    await rate_limit.hit(session, "login", f"{data.email}|{ip}", 10)
    await rate_limit.hit(session, "login-ip", ip, 100)
    user = await session.scalar(select(User).where(User.email == data.email))
    if not await verify_password(data.password, user.password_hash if user else None) or not user:
        raise Unauthorized("Incorrect email or password")
    if user.password_hash and _hasher.check_needs_rehash(user.password_hash):
        user.password_hash = await hash_password(data.password)
    return user, await open_session(session, user)


async def update_profile(session: AsyncSession, user: User, data: ProfilePatch) -> User:
    values = data.model_dump(exclude_unset=True)
    await _check_country(session, values.get("country_code"))
    for field, value in values.items():
        setattr(user, field, value)
    await session.commit()
    return user


async def _confirm_password(session: AsyncSession, user: User, password: str | None) -> None:
    if user.password_hash is None:
        return  # compte Google sans mot de passe
    await rate_limit.hit(session, "confirm", str(user.id), 10)
    if not await verify_password(password or "", user.password_hash):
        raise Forbidden("Incorrect password")


async def change_password(
    session: AsyncSession, current: UserSession, data: PasswordChange
) -> None:
    user = current.user
    await _confirm_password(session, user, data.current_password)
    user.password_hash = await hash_password(data.new_password)
    # Les autres appareils sont deconnectes, au cas ou le compte etait compromis.
    await close_all_sessions(session, user.id, keep=current.id)
    await session.commit()


async def delete_account(session: AsyncSession, user: User, password: str | None) -> None:
    await _confirm_password(session, user, password)
    await session.execute(delete(User).where(User.id == user.id))
    await session.commit()


async def purge_expired(session: AsyncSession) -> None:
    await session.execute(delete(UserSession).where(UserSession.expires_at < datetime.now(UTC)))
