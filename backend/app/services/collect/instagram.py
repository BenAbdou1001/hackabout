"""Publications d'un club sur Instagram, par l'API officielle de Meta (Business Discovery).

Le compte lu doit etre professionnel. Chaque publication n'est lue qu'une fois par le modele.
https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery
"""

import json
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlencode, urlsplit

from app.config import settings
from app.dto.collect import ExtractedEvent
from app.exceptions import BadRequest, ServiceUnavailable
from app.logger import logger
from app.models import Source
from app.services import poster
from app.services.collect.extract import parse_datetime
from app.services.collect.fetcher import ApiError, Fetcher, FetchError, NotReady

API_URL = "https://graph.facebook.com/v27.0"
FIELDS = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp"
POSTS_PER_VISIT = 12
# Chaque lecture consomme le quota Gemini : le reste attend la visite suivante.
READS_PER_VISIT = 5
MAX_AGE = timedelta(days=45)
IMAGE_HOSTS = (".cdninstagram.com", ".fbcdn.net")
TOKEN_ERRORS = {4, 10, 17, 32, 102, 190, 200, 613}  # jeton, droits ou limite d'appels


@dataclass
class Reading:
    events: list[ExtractedEvent] = field(default_factory=list)
    read_keys: set[str] = field(default_factory=set)


def username(url: str) -> str:
    parts = urlsplit(url)
    name = parts.path.strip("/")
    if parts.hostname not in ("instagram.com", "www.instagram.com") or not re.fullmatch(
        r"[A-Za-z0-9._]{1,30}", name
    ):
        raise BadRequest("Adresse attendue : https://www.instagram.com/nom_du_compte/")
    return name


async def _posts(name: str, fetcher: Fetcher) -> list[dict[str, Any]]:
    if not (settings.INSTAGRAM_USER_ID and settings.INSTAGRAM_ACCESS_TOKEN):
        raise NotReady("INSTAGRAM_USER_ID ou INSTAGRAM_ACCESS_TOKEN manque dans .env")
    media = f"media.limit({POSTS_PER_VISIT}){{{FIELDS}}}"
    query = urlencode({"fields": f"business_discovery.username({name}){{{media}}}"})
    headers = {"Authorization": f"Bearer {settings.INSTAGRAM_ACCESS_TOKEN}"}
    try:
        body = await fetcher.get_api(f"{API_URL}/{settings.INSTAGRAM_USER_ID}?{query}", headers)
    except ApiError as exc:
        # Le message de Meta peut contenir le jeton : on ne garde que le code.
        try:
            code = json.loads(exc.body)["error"]["code"]
        except (ValueError, KeyError, TypeError):
            raise FetchError(f"Instagram : HTTP {exc.status}") from exc
        if code in TOKEN_ERRORS:
            raise NotReady(f"Instagram : jeton, droits ou limite d'appels (code {code})") from exc
        raise FetchError(
            f"@{name} illisible : compte personnel ou renomme ? (code {code})"
        ) from exc
    try:
        # Un compte sans publication n'a pas de champ media.
        return json.loads(body)["business_discovery"].get("media", {}).get("data", [])
    except (ValueError, KeyError, AttributeError) as exc:
        raise FetchError("Reponse inattendue d'Instagram") from exc


async def _image(post: dict[str, Any], fetcher: Fetcher) -> bytes | None:
    is_video = post.get("media_type") == "VIDEO"
    url = post.get("thumbnail_url") if is_video else post.get("media_url")
    if not isinstance(url, str) or not (urlsplit(url).hostname or "").endswith(IMAGE_HOSTS):
        return None
    try:
        data = await fetcher.get_file(url)
    except FetchError as exc:
        logger.warning("Affiche non telechargee : %s", type(exc).__name__)
        return None
    return data if poster.image_type(data) else None


async def read_posts(
    source: Source, seen: set[str], tag_slugs: list[str], fetcher: Fetcher
) -> Reading:
    result = Reading()
    oldest = datetime.now(UTC) - MAX_AGE
    for post in await _posts(username(source.url), fetcher):
        key, published = str(post.get("id")), parse_datetime(post.get("timestamp"), "UTC")
        if key in seen or published is None or published < oldest:
            continue
        if len(result.read_keys) == READS_PER_VISIT:
            break
        caption, image = post.get("caption"), await _image(post, fetcher)
        try:
            if image:
                reading = await poster.read_poster(image, caption, tag_slugs, published)
            elif caption:
                reading = await poster.read_text(caption, tag_slugs, published)
            else:
                result.read_keys.add(key)
                continue
        except ServiceUnavailable as exc:
            # Quota ou panne : on garde ce qui est lu, le reste attendra.
            if not result.read_keys:
                raise NotReady(exc.message) from exc
            logger.warning("%s : lecture arretee, %s", source.name, exc.message)
            break
        result.read_keys.add(key)
        try:
            event = poster.to_event(
                reading, key, post.get("permalink") or source.url, source.timezone
            )
        except BadRequest:
            continue  # recap, recrutement, fete... pas un event a annoncer
        result.events.append(event)
    return result
