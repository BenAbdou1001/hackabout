import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from sqlalchemy import select

from app.models import Source
from app.services.collect.fetcher import Fetcher
from app.services.collect.run import check_source

BASE = "https://club.test"


def when(days: int) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).replace(microsecond=0).isoformat()


START = when(30)


class Site:
    """Un faux site de club : une liste, et une fiche par evenement."""

    def __init__(self):
        self.events: dict[str, dict] = {}
        self.listed: set[str] | None = None
        self.down = False

    def put(self, slug: str, name: str = "Hackathon Alger", **fields) -> None:
        place = {"@type": "Place", "address": {"addressCountry": "DZ", "addressLocality": "Alger"}}
        self.events[slug] = {
            "@type": "Event", "name": name, "startDate": START, "location": place, **fields,
        }  # fmt: skip

    def __call__(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if self.down:
            return httpx.Response(500)
        if path == "/":
            slugs = self.events if self.listed is None else self.listed
            return httpx.Response(
                200, text="".join(f'<a href="/events/{s}">{s}</a>' for s in slugs)
            )
        node = self.events.get(path.removeprefix("/events/"))
        if node is None:
            return httpx.Response(404)
        return httpx.Response(
            200, text=f'<script type="application/ld+json">{json.dumps(node)}</script>'
        )


@pytest.fixture
def site():
    return Site()


@pytest.fixture
async def visit(session_factory, site):
    async def public(host: str, port: int) -> list[str]:
        return ["93.184.216.34"]

    async def _visit(source: Source, handler=None) -> None:
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler or site)) as client:
            await check_source(
                session_factory, source.id, Fetcher(client, delay=0, resolver=public)
            )

    return _visit


@pytest.fixture
async def make_source(session):
    async def _make(url: str = f"{BASE}/", **fields) -> Source:
        defaults = {"name": url, "follow_links": "/events/", "country_code": "DZ"}
        source = Source(url=url, **(defaults | fields))
        session.add(source)
        await session.commit()
        return source

    return _make


@pytest.fixture
def rows(session_factory):
    async def _rows(model):
        async with session_factory() as s:
            return list(await s.scalars(select(model).order_by(model.created_at)))

    return _rows
