from collections.abc import AsyncIterator

import pytest
from alembic.config import Config
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from alembic import command
from app.config import settings
from app.database import get_session
from app.main import app

# Tables remplies par les migrations : on les garde entre les tests.
REFERENCE_TABLES = {"countries", "tags", "alembic_version"}


@pytest.fixture(scope="session")
def database_url() -> str:
    url = settings.TEST_DATABASE_URL
    # Les tests vident la base : on refuse toute base qui n'est pas dediee.
    if not (url and (make_url(url).database or "").endswith("_test")):
        pytest.exit("TEST_DATABASE_URL doit designer une base dont le nom finit par _test", 1)
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    command.upgrade(config, "head")
    return url


@pytest.fixture(autouse=True)
def no_real_email(monkeypatch):
    monkeypatch.setattr(settings, "SMTP_HOST", "")


@pytest.fixture
async def session_factory(database_url: str) -> AsyncIterator[async_sessionmaker[AsyncSession]]:
    engine = create_async_engine(database_url, poolclass=NullPool)
    async with engine.begin() as conn:
        tables = await conn.scalars(
            text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")
        )
        if names := set(tables) - REFERENCE_TABLES:
            await conn.execute(text(f"TRUNCATE {', '.join(sorted(names))} CASCADE"))
    yield async_sessionmaker(engine, expire_on_commit=False)
    await engine.dispose()


@pytest.fixture
async def session(session_factory) -> AsyncIterator[AsyncSession]:
    async with session_factory() as s:
        yield s


@pytest.fixture
async def api(session_factory) -> AsyncIterator[AsyncClient]:
    async def override() -> AsyncIterator[AsyncSession]:
        async with session_factory() as s:
            yield s

    app.dependency_overrides[get_session] = override
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client
    app.dependency_overrides.clear()
