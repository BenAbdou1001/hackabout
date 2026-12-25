"""Process separate from the API: schedules source visits and runs them.

Run with: uv run python -m app.worker
"""

import asyncio
import json
import signal
import uuid
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from nats.aio.msg import Msg
from nats.errors import TimeoutError as NatsTimeout
from nats.js.api import ConsumerConfig
from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal, engine
from app.logger import logger
from app.models import Source
from app.services import auth, details, rate_limit
from app.services.collect.run import check_source
from app.services.queue import CHECK_SOURCE, STREAM, close_queue, get_jetstream, publish_check

SCHEDULE_EVERY = 60
CONCURRENCY = 3
ACK_WAIT = 60
HEARTBEAT = 20
MAX_DELIVER = 5
DETAILS_BATCH = 6
DETAILS_EVERY = 60
DETAILS_PER_DAY = 300  # the free quota is 500 readings: the rest is for the sources
DETAILS_PAUSE = 1800  # quota reached or nothing left to complete
# A visit published but never done is offered again after this delay.
LEASE = timedelta(hours=1)


async def schedule_due() -> int:
    """Publish a visit for each source whose time has come."""
    now = datetime.now(UTC)
    async with SessionLocal() as session:
        due = await session.scalars(
            select(Source)
            .where(Source.is_active, Source.next_check_at <= now)
            .order_by(Source.next_check_at)
            .limit(100)
            .with_for_update(skip_locked=True)
        )
        count = 0
        for source in due:
            await publish_check(source.id)
            source.next_check_at = now + LEASE
            count += 1
        await session.commit()
    return count


async def purge() -> None:
    """Delete expired sessions and old attempt counters."""
    async with SessionLocal() as session, session.begin():
        await auth.purge_expired(session)
        await rate_limit.purge(session)


async def _scheduler() -> None:
    while True:
        try:
            await purge()
            if count := await schedule_due():
                logger.info("%d visit(s) scheduled", count)
        except Exception:
            logger.exception("Scheduling failed, retrying in %ds", SCHEDULE_EVERY)
        await asyncio.sleep(SCHEDULE_EVERY)


async def _complete_details() -> None:
    """A small batch per minute, to stay under the model's free limit."""
    day, count = None, 0
    while settings.GEMINI_API_KEY:
        # The quota starts again at midnight in California.
        if day != (today := datetime.now(ZoneInfo("America/Los_Angeles")).date()):
            day, count = today, 0
        if count >= DETAILS_PER_DAY:
            await asyncio.sleep(DETAILS_PAUSE)
            continue
        try:
            async with SessionLocal() as session:
                waiting = await details.sites_waiting(session)
            done = 0 if waiting else await details.complete_batch(SessionLocal, DETAILS_BATCH)
        except Exception:
            logger.exception("Details interrupted")
            done = 0
        count += done
        await asyncio.sleep(DETAILS_EVERY if done == DETAILS_BATCH else DETAILS_PAUSE)


async def _heartbeat(msg: Msg) -> None:
    while True:
        await asyncio.sleep(HEARTBEAT)
        await msg.in_progress()


async def handle(msg: Msg) -> None:
    try:
        source_id = uuid.UUID(json.loads(msg.data)["source_id"])
    except (ValueError, KeyError, TypeError):
        logger.error("Unreadable message, dropped")
        await msg.term()
        return
    heartbeat = asyncio.create_task(_heartbeat(msg))
    try:
        await check_source(SessionLocal, source_id)
        await msg.ack()
    except Exception:
        # Failure on our side (database, bug): give the message back instead of losing it.
        logger.exception("Visit of %s interrupted, it will be resumed", source_id)
        await msg.nak(delay=60)
    finally:
        heartbeat.cancel()


async def _consume(stop: asyncio.Event) -> None:
    js = await get_jetstream()
    subscription = await js.pull_subscribe(
        CHECK_SOURCE,
        durable="collector",
        stream=STREAM,
        config=ConsumerConfig(ack_wait=ACK_WAIT, max_deliver=MAX_DELIVER),
    )
    slots = asyncio.Semaphore(CONCURRENCY)
    running: set[asyncio.Task] = set()

    async def run(msg: Msg) -> None:
        try:
            await handle(msg)
        finally:
            slots.release()

    while not stop.is_set():
        # Only take a message if a slot is free.
        await slots.acquire()
        try:
            [msg] = await subscription.fetch(1, timeout=5)
        except NatsTimeout:
            slots.release()
            continue
        task = asyncio.create_task(run(msg))
        running.add(task)
        task.add_done_callback(running.discard)
    # NATS will redeliver unfinished visits.
    for task in running:
        task.cancel()


async def main() -> None:
    stop = asyncio.Event()
    for sig in (signal.SIGTERM, signal.SIGINT):
        asyncio.get_running_loop().add_signal_handler(sig, stop.set)
    background = [asyncio.create_task(job()) for job in (_scheduler, _complete_details)]
    logger.info("Worker started")
    try:
        await _consume(stop)
    finally:
        for task in background:
            task.cancel()
        await close_queue()
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
