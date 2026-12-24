"""Polite downloads: robots.txt, delay between requests, internal addresses refused."""

import asyncio
import ipaddress
import socket
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import httpx

from app.config import settings

MAX_BYTES = 8 * 1024 * 1024
MAX_REDIRECTS = 5


class FetchError(Exception):
    """The page could not be read."""


class NotAllowed(FetchError):
    """The site or our own rules forbid this page."""


class NotReady(FetchError):
    """Missing key, expired token or quota reached: the source itself did nothing wrong."""


class ApiError(FetchError):
    """An API refused the request."""

    def __init__(self, status: int, host: str, body: str):
        super().__init__(f"HTTP {status} on {host}")
        self.status, self.body = status, body


@dataclass
class Page:
    url: str
    status: int
    text: str = ""
    etag: str | None = None
    last_modified: str | None = None

    @property
    def not_modified(self) -> bool:
        return self.status == 304

    @property
    def gone(self) -> bool:
        return self.status in (404, 410)


async def resolve(host: str, port: int) -> list[str]:
    infos = await asyncio.get_running_loop().getaddrinfo(host, port, type=socket.SOCK_STREAM)
    return [info[4][0] for info in infos]


class Fetcher:
    """Keep it for a whole visit: delays and robots.txt are remembered per site."""

    def __init__(
        self,
        client: httpx.AsyncClient,
        delay: float | None = None,
        resolver: Callable[[str, int], Awaitable[list[str]]] = resolve,
    ):
        self._client = client
        self._delay = settings.CRAWL_DELAY_SECONDS if delay is None else delay
        self._resolver = resolver
        self._robots: dict[str, RobotFileParser] = {}
        self._last_request: dict[str, float] = {}

    async def get(
        self, url: str, etag: str | None = None, last_modified: str | None = None
    ) -> Page:
        headers = {}
        if etag:
            headers["If-None-Match"] = etag
        if last_modified:
            headers["If-Modified-Since"] = last_modified

        for _ in range(MAX_REDIRECTS + 1):
            await self._check_allowed(url)
            response, body = await self._request(url, headers)
            location = response.headers.get("location")
            if response.is_redirect and location:
                url = urljoin(url, location)
                continue
            page = Page(
                url=url,
                status=response.status_code,
                text=body,
                etag=response.headers.get("etag"),
                last_modified=response.headers.get("last-modified"),
            )
            if page.not_modified or page.gone or response.is_success:
                return page
            raise FetchError(f"HTTP {response.status_code} on {url}")
        raise FetchError(f"Too many redirects on {url}")

    async def get_api(self, url: str, headers: dict[str, str]) -> str:
        """Official API opened with a key: robots.txt is meant for robots, not for these calls.
        No redirect is followed, so that the key is never sent elsewhere."""
        response, body = await self._request(url, headers)
        if not response.is_success:
            raise ApiError(response.status_code, urlsplit(url).netloc, body)
        return body

    async def get_file(self, url: str) -> bytes:
        """File whose address comes from an official API."""
        response, body = await self._download(url, {})
        if not response.is_success:
            raise FetchError(f"HTTP {response.status_code} on {urlsplit(url).netloc}")
        return body

    async def _check_allowed(self, url: str) -> None:
        parts = urlsplit(url)
        origin = f"{parts.scheme}://{parts.netloc}"
        if origin not in self._robots:
            self._robots[origin] = await self._load_robots(origin)
        if not self._robots[origin].can_fetch(settings.CRAWLER_USER_AGENT, url):
            raise NotAllowed(f"robots.txt forbids {url}")

    async def _load_robots(self, origin: str) -> RobotFileParser:
        robots = RobotFileParser()
        url = f"{origin}/robots.txt"
        for _ in range(MAX_REDIRECTS + 1):
            response, body = await self._request(url, {})
            location = response.headers.get("location")
            if response.is_redirect and location:
                url = urljoin(url, location)
                continue
            if response.status_code >= 500 or response.status_code == 429:
                raise FetchError(f"robots.txt unavailable on {origin}")
            robots.parse(body.splitlines() if response.is_success else [])
            return robots
        raise FetchError(f"Too many redirects for robots.txt on {origin}")

    async def _request(self, url: str, headers: dict[str, str]) -> tuple[httpx.Response, str]:
        response, body = await self._download(url, headers)
        try:
            return response, body.decode(response.charset_encoding or "utf-8", errors="replace")
        except LookupError:
            return response, body.decode("utf-8", errors="replace")

    async def _download(self, url: str, headers: dict[str, str]) -> tuple[httpx.Response, bytes]:
        await self._check_public(url)
        await self._wait_turn(url)
        try:
            async with self._client.stream(
                "GET",
                url,
                headers={"User-Agent": settings.CRAWLER_USER_AGENT, **headers},
                follow_redirects=False,
                timeout=25,
            ) as response:
                body = bytearray()
                async for chunk in response.aiter_bytes():
                    body += chunk
                    if len(body) > MAX_BYTES:
                        raise FetchError(f"Page too large: {url}")
        except httpx.HTTPError as exc:
            raise FetchError(f"{type(exc).__name__} on {url}") from exc
        return response, bytes(body)

    async def _check_public(self, url: str) -> None:
        """Refuse internal addresses: a submitted URL must not open up our network."""
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise NotAllowed(f"Address refused: {url}")
        try:
            port = parts.port or (443 if parts.scheme == "https" else 80)
            addresses = await self._resolver(parts.hostname, port)
        except (OSError, ValueError) as exc:
            raise FetchError(f"Site not found: {parts.hostname}") from exc
        if not addresses or not all(ipaddress.ip_address(a).is_global for a in addresses):
            raise NotAllowed(f"Internal address refused: {parts.hostname}")

    async def _wait_turn(self, url: str) -> None:
        parts = urlsplit(url)
        robots = self._robots.get(f"{parts.scheme}://{parts.netloc}")
        asked = robots.crawl_delay(settings.CRAWLER_USER_AGENT) if robots else None
        delay = max(self._delay, min(float(asked or 0), 30))
        elapsed = time.monotonic() - self._last_request.get(parts.netloc, float("-inf"))
        if elapsed < delay:
            await asyncio.sleep(delay - elapsed)
        self._last_request[parts.netloc] = time.monotonic()
