"""Connexion avec Google : code d'autorisation, PKCE, state et nonce."""

import base64
import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode

import httpx
import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.exceptions import BadRequest, ServiceUnavailable
from app.logger import logger
from app.models import User
from app.services.auth import ALGORITHM, Tokens, close_all_sessions, open_session

AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
ISSUERS = ("https://accounts.google.com", "accounts.google.com")
FLOW_LIFETIME = timedelta(minutes=10)


def redirect_uri() -> str:
    return f"{settings.API_URL.rstrip('/')}/auth/google/callback"


def safe_path(path: str) -> str:
    """Chemin interne au site seulement, sinon le lien pourrait renvoyer vers un site pirate."""
    if not path.startswith("/") or path.startswith("//") or "\\" in path or not path.isprintable():
        return "/"
    return path


def start(next_path: str) -> tuple[str, str]:
    """(adresse Google, jeton de suivi a garder en cookie)."""
    if not (settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET):
        raise ServiceUnavailable("Google sign-in is not available")
    state, nonce, verifier = (secrets.token_urlsafe(32) for _ in range(3))
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
    query = urlencode(
        {
            "client_id": settings.GOOGLE_CLIENT_ID,
            "redirect_uri": redirect_uri(),
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "nonce": nonce,
            "code_challenge": challenge.rstrip(b"=").decode(),
            "code_challenge_method": "S256",
        }
    )
    flow = {
        "type": "google",
        "state": state,
        "nonce": nonce,
        "verifier": verifier,
        "next": safe_path(next_path),
        "exp": datetime.now(UTC) + FLOW_LIFETIME,
    }
    return f"{AUTHORIZE_URL}?{query}", jwt.encode(flow, settings.JWT_SECRET, algorithm=ALGORITHM)


def read_flow(cookie: str | None, state: str) -> dict[str, str]:
    try:
        flow = jwt.decode(cookie or "", settings.JWT_SECRET, algorithms=[ALGORITHM])
    except jwt.InvalidTokenError as exc:
        raise BadRequest("Google sign-in expired, please try again") from exc
    if flow.get("type") != "google" or not secrets.compare_digest(
        flow["state"].encode(), state.encode()
    ):
        raise BadRequest("Google sign-in failed, please try again")
    return flow


async def exchange_code(code: str, verifier: str) -> str:
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                TOKEN_URL,
                data={
                    "grant_type": "authorization_code",
                    "code": code,
                    "client_id": settings.GOOGLE_CLIENT_ID,
                    "client_secret": settings.GOOGLE_CLIENT_SECRET,
                    "redirect_uri": redirect_uri(),
                    "code_verifier": verifier,
                },
            )
            if response.status_code != 200:
                logger.warning("Google a refuse le code : HTTP %s", response.status_code)
                raise BadRequest("Google refused the sign-in, please try again")
            return response.json()["id_token"]
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        raise ServiceUnavailable("Google is unreachable") from exc


def read_identity(id_token: str, nonce: str) -> dict:
    """Le jeton vient directement de Google en HTTPS : la norme OpenID dispense alors de verifier
    sa signature (Core, 3.1.3.7), mais pas son contenu."""
    try:
        claims = jwt.decode(
            id_token,
            options={
                "verify_signature": False,
                "verify_exp": True,
                "verify_aud": True,
                "verify_iss": True,
                "require": ["exp", "aud", "iss", "sub"],
            },
            audience=settings.GOOGLE_CLIENT_ID,
            issuer=ISSUERS,
            leeway=30,
        )
    except jwt.InvalidTokenError as exc:
        raise BadRequest("Invalid response from Google") from exc
    if claims.get("nonce") != nonce:
        raise BadRequest("Invalid response from Google")
    if not claims.get("email") or claims.get("email_verified") is not True:
        raise BadRequest("This Google account's email is not verified")
    return claims


async def sign_in(session: AsyncSession, claims: dict) -> Tokens:
    email = claims["email"].lower()
    user = await session.scalar(select(User).where(User.google_sub == claims["sub"]))
    if user is None:
        user = await session.scalar(select(User).where(User.email == email))
        if user is not None and user.google_sub is not None:
            raise BadRequest("This email is already linked to another Google account")
        if user is None:
            name = str(claims.get("name") or email.split("@")[0])[:120]
            user = User(email=email, full_name=name)
            session.add(user)
        elif not user.email_verified:
            # Quelqu'un a pu creer ce compte avec l'email d'un autre : Google prouve qui en est le
            # proprietaire, donc l'ancien mot de passe et ses connexions ne valent plus rien.
            user.password_hash = None
            await close_all_sessions(session, user.id)
        user.google_sub = claims["sub"]
        user.email_verified = True
        await session.flush()
    return await open_session(session, user)


async def finish(
    session: AsyncSession, cookie: str | None, state: str, code: str
) -> tuple[Tokens, str]:
    flow = read_flow(cookie, state)
    claims = read_identity(await exchange_code(code, flow["verifier"]), flow["nonce"])
    return await sign_in(session, claims), flow["next"]
