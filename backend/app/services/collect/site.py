"""Lecture du site officiel d'un event : sa page, puis sa page de billets s'il y en a une."""

import hashlib
import re
from dataclasses import dataclass
from urllib.parse import urldefrag, urljoin, urlsplit

from selectolax.lexbor import LexborHTMLParser

from app.dto.collect import ExtractedEvent
from app.exceptions import BadRequest, ServiceUnavailable
from app.logger import logger
from app.services import poster
from app.services.collect.extract import events_from_html
from app.services.collect.fetcher import Fetcher, FetchError, NotAllowed, NotReady

# Leurs conditions refusent la reprise de leur contenu, ou il faut un compte : on garde le lien.
CLOSED_SITES = (
    "luma.com", "lu.ma", "mlh.io", "mlh.com", "meetup.com", "devpost.com", "devfolio.co",
    "facebook.com", "instagram.com", "linkedin.com", "x.com", "twitter.com",
)  # fmt: skip
TICKETS = re.compile(r"ticket|billet|pricing|tarif|/prices?\b|regist(er|ration)|inscription", re.I)
MAX_PAGE_TEXT = 20_000


@dataclass
class Site:
    url: str
    text: str
    image_url: str | None
    structured: list[ExtractedEvent]

    @property
    def fingerprint(self) -> str:
        return hashlib.sha256(self.text.encode()).hexdigest()


def is_closed(url: str) -> bool:
    host = (urlsplit(url).hostname or "").lower()
    return any(host == site or host.endswith(f".{site}") for site in CLOSED_SITES)


def visible_text(html: str) -> str:
    tree = LexborHTMLParser(html)
    # Certains sites n'affichent rien sans JavaScript, mais se decrivent pour les moteurs.
    head = [tree.css_first("title").text() if tree.css_first("title") else ""]
    for name in ("description", "og:title", "og:description"):
        for node in tree.css(f'meta[name="{name}"], meta[property="{name}"]'):
            head.append(node.attributes.get("content") or "")
    for node in tree.css("script, style, noscript, svg, template, title"):
        node.decompose()
    raw = [*head, *tree.text(separator="\n").splitlines()]
    lines = (" ".join(line.split()) for line in raw)
    return "\n".join(dict.fromkeys(line for line in lines if line))


def _image(html: str, base: str) -> str | None:
    node = LexborHTMLParser(html).css_first('meta[property="og:image"]')
    content = node.attributes.get("content") if node else None
    return urljoin(base, content) if content else None


def _tickets_link(html: str, base: str) -> str | None:
    host = (urlsplit(base).hostname or "").removeprefix("www.")
    for anchor in LexborHTMLParser(html).css("a[href]"):
        url = urldefrag(urljoin(base, anchor.attributes.get("href") or "")).url
        same_site = (urlsplit(url).hostname or "").endswith(host)
        if same_site and url != urldefrag(base).url and TICKETS.search(urlsplit(url).path):
            return url
    return None


async def read_site(url: str, timezone: str, fetcher: Fetcher) -> Site:
    if is_closed(url):
        raise NotAllowed(f"Site ferme aux robots par ses conditions : {url}")
    page = await fetcher.get(url)
    if page.gone:
        raise FetchError(f"Page introuvable : {url}")
    if is_closed(page.url):
        raise NotAllowed(f"Site ferme aux robots par ses conditions : {page.url}")
    text = visible_text(page.text)[:MAX_PAGE_TEXT]
    if tickets := _tickets_link(page.text, page.url):
        try:
            extra = await fetcher.get(tickets)
            if not extra.gone and not is_closed(extra.url):
                text += f"\n\n--- Page des billets ---\n{visible_text(extra.text)[:MAX_PAGE_TEXT]}"
        except FetchError as exc:
            logger.info("Page des billets ignoree : %s", exc)
    return Site(
        url=page.url,
        text=text,
        image_url=_image(page.text, page.url),
        structured=events_from_html(page.text, page.url, timezone),
    )


async def read_official_page(
    url: str, timezone: str, seen: set[str], tag_slugs: list[str], fetcher: Fetcher
) -> tuple[ExtractedEvent | None, str | None]:
    """(prochaine edition, empreinte de la page), ou (None, None) si rien n'a change."""
    site = await read_site(url, timezone, fetcher)
    if site.fingerprint in seen:
        return None, None
    try:
        reading = await poster.read_text(site.text, tag_slugs)
        event = poster.to_event(reading, url, url, timezone)
    except ServiceUnavailable as exc:
        raise NotReady(exc.message) from exc
    except BadRequest:
        return None, site.fingerprint
    if event.starts_at is None:
        return None, site.fingerprint  # prochaine edition pas encore datee
    # Une fiche par edition : celle de l'an prochain ne remplace pas la precedente.
    event.key = f"{url}#{event.starts_at.year}"
    event.registration_url = event.registration_url or url
    event.image_url = site.image_url
    event.ai_fields = poster.filled_fields(event)
    return event, site.fingerprint
