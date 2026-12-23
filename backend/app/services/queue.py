"""File de travaux durable (NATS JetStream) : un travail survit au redemarrage de l'API."""

import asyncio
import json
import uuid

import nats
from nats.aio.client import Client
from nats.js import JetStreamContext
from nats.js.api import RetentionPolicy, StreamConfig

from app.config import settings

STREAM = "HACKGLOBE_JOBS"
CHECK_SOURCE = "jobs.check_source"

_client: Client | None = None
_lock = asyncio.Lock()


async def get_jetstream() -> JetStreamContext:
    global _client
    async with _lock:
        if _client is None or _client.is_closed:
            client = await nats.connect(settings.NATS_URL, connect_timeout=5)
            await client.jetstream().add_stream(
                StreamConfig(name=STREAM, subjects=["jobs.>"], retention=RetentionPolicy.WORK_QUEUE)
            )
            _client = client
        return _client.jetstream()


async def publish_check(source_id: uuid.UUID) -> None:
    js = await get_jetstream()
    await js.publish(CHECK_SOURCE, json.dumps({"source_id": str(source_id)}).encode())


async def close_queue() -> None:
    global _client
    if _client is not None:
        await _client.close()
        _client = None
