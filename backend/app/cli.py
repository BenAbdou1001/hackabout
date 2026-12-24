"""Administration commands. There is deliberately no HTTP route for this.

Run from the project root, for example: make pending
"""

import argparse
import asyncio
import csv
import re
import sys
import unicodedata
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from pydantic import ValidationError
from sqlalchemy import String, cast, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import SessionLocal, engine
from app.dto.admin import SourceIn, SourcePatch
from app.dto.collect import ExtractedEvent
from app.exceptions import AppError, BadRequest, Conflict, NotFound
from app.models import (
    Base,
    ChangeStatus,
    Event,
    EventChange,
    EventReport,
    EventStatus,
    Source,
    SourceKind,
)
from app.services import admin, details, imports
from app.services.collect.extract import parse_datetime

DISPLAY_TIMEZONE = ZoneInfo("Africa/Algiers")


def clean(value: object) -> str:
    """Text from a website: without control characters, which could drive the terminal."""
    text = " ".join(str(value).split())
    return "".join(c for c in text if unicodedata.category(c) not in ("Cc", "Cf"))


def show_date(value: datetime | None) -> str:
    return value.astimezone(DISPLAY_TIMEZONE).strftime("%Y-%m-%d %H:%M") if value else "no date"


def short(id_: object) -> str:
    return str(id_)[:8]


async def find[T: Base](session: AsyncSession, model: type[T], prefix: str) -> T:
    """Find a row by the start of its id, as shown in the lists."""
    prefix = prefix.lower()
    if not re.fullmatch(r"[0-9a-f-]{4,36}", prefix):
        raise BadRequest("Expected an id: at least its first 4 characters")
    rows = list(
        await session.scalars(
            select(model).where(cast(model.id, String).startswith(prefix)).limit(2)
        )
    )
    if not rows:
        raise NotFound(f"Nothing matches {prefix}")
    if len(rows) > 1:
        raise Conflict(f"Several rows start with {prefix}: add more characters")
    return rows[0]


def print_event(event: Event) -> None:
    place = ", ".join(clean(p) for p in (event.city, event.country_code) if p) or "unknown place"
    print(f"{short(event.id)}  {show_date(event.starts_at)}  {clean(event.title)}")
    print(f"          {event.type} | {place} | {clean(event.organizer_name or 'organizer ?')}")
    if event.source_url:
        print(f"          {clean(event.source_url)}")
    if event.possible_duplicate_of:
        print(f"          ! possible duplicate of {short(event.possible_duplicate_of)}")


def print_source(source: Source) -> None:
    state = "active" if source.is_active else "PAUSED"
    trust = "trusted" if source.is_trusted else "moderated"
    print(f"{short(source.id)}  {clean(source.name)}  [{state}, {trust}]")
    print(
        f"          {source.last_event_count} event(s) | "
        f"last visit: {show_date(source.last_checked_at) if source.last_checked_at else 'never'} | "
        f"next: {show_date(source.next_check_at)}"
    )
    print(f"          {clean(source.url)}")
    if source.last_error:
        print(f"          ! {source.consecutive_failures} failure(s): {clean(source.last_error)}")


async def cmd_sources(session: AsyncSession, args: argparse.Namespace) -> None:
    sources = await admin.list_sources(session)
    for source in sources:
        print_source(source)
    print(f"{len(sources)} source(s)")


async def cmd_source_add(session: AsyncSession, args: argparse.Namespace) -> None:
    data = SourceIn(
        name=args.name,
        url=args.url,
        kind=args.kind,
        follow_links=args.follow,
        country_code=args.country,
        organizer_name=args.organizer,
        is_trusted=args.trusted,
    )
    print_source(await admin.create_source(session, data))
    print("Added: first visit within a minute if the worker is running")


def read_csv(path: Path) -> list[dict[str, str]]:
    try:
        with path.open(newline="", encoding="utf-8") as file:
            return [{k: v for k, v in row.items() if k and v} for row in csv.DictReader(file)]
    except (OSError, UnicodeDecodeError) as exc:
        raise BadRequest(f"Cannot read file: {path}") from exc


async def cmd_sources_import(session: AsyncSession, args: argparse.Namespace) -> None:
    items = [SourceIn.model_validate(row) for row in read_csv(args.file)]
    added, known = await admin.import_sources(session, items)
    print(f"{added} source(s) added, {known} already there")


async def cmd_events_import(session: AsyncSession, args: argparse.Namespace) -> None:
    items = []
    for row in read_csv(args.file):
        url = row.get("page_url", "")
        dates = {k: parse_datetime(row[k], "UTC") for k in ("starts_at", "ends_at") if row.get(k)}
        items.append(
            ExtractedEvent.model_validate({"key": url, "registration_url": url} | row | dates)
        )
    added, known = await imports.import_events(session, items)
    print(f"{added} event(s) published, {known} already known")


async def cmd_source_set(session: AsyncSession, args: argparse.Namespace) -> None:
    source = await find(session, Source, args.id)
    changes = {
        "trust": {"is_trusted": True},
        "untrust": {"is_trusted": False},
        "pause": {"is_active": False},
        "resume": {"is_active": True},
    }[args.action]
    print_source(await admin.update_source(session, source.id, SourcePatch(**changes)))


async def cmd_source_check(session: AsyncSession, args: argparse.Namespace) -> None:
    source = await find(session, Source, args.id)
    await admin.check_now(session, source.id)
    print("Visit requested: it starts within a minute if the worker is running")


async def cmd_events(session: AsyncSession, args: argparse.Namespace) -> None:
    events = await admin.list_events(session, EventStatus(args.status), args.limit, 0)
    for event in events:
        print_event(event)
    more = " (raise --limit to see more)" if len(events) == args.limit else ""
    print(f"{len(events)} event(s) with status {args.status}{more}")


async def cmd_show(session: AsyncSession, args: argparse.Namespace) -> None:
    event = await find(session, Event, args.id)
    for column in Event.__table__.columns:
        value = getattr(event, column.key)
        if value is not None:
            shown = show_date(value) if isinstance(value, datetime) else clean(value)
            print(f"{column.key:22} {shown}")
    print(f"{'tags':22} {', '.join(t.slug for t in event.tags) or '-'}")
    for doubt in await admin.event_doubts(session, event.id):
        print(f"{'to check':22} {clean(doubt)}")


async def cmd_details(session: AsyncSession, args: argparse.Namespace) -> None:
    done = await details.complete_batch(SessionLocal, args.limit)
    print(f"{done} record(s) visited")


async def cmd_approve(session: AsyncSession, args: argparse.Namespace) -> None:
    event = await find(session, Event, args.id)
    await admin.moderate_event(session, event.id, True)
    print(f"Published: {clean(event.title)}")


async def cmd_reject(session: AsyncSession, args: argparse.Namespace) -> None:
    event = await find(session, Event, args.id)
    await admin.moderate_event(session, event.id, False)
    print(f"Rejected: {clean(event.title)}")


async def cmd_merge(session: AsyncSession, args: argparse.Namespace) -> None:
    event = await find(session, Event, args.id)
    target = await find(session, Event, args.into)
    title = clean(event.title)
    await admin.merge_event(session, event.id, target.id)
    print(f'"{title}" merged into "{clean(target.title)}"')


async def cmd_changes(session: AsyncSession, args: argparse.Namespace) -> None:
    changes = await admin.list_changes(session, ChangeStatus.PENDING, None, args.limit)
    for change in changes:
        event = await session.get_one(Event, change.event_id)
        print(f"{short(change.id)}  {clean(event.title)}")
        print(f"          {change.field}: {clean(change.old_value)} -> {clean(change.new_value)}")
    print(f"{len(changes)} pending change(s)")


async def cmd_change(session: AsyncSession, args: argparse.Namespace) -> None:
    change = await find(session, EventChange, args.id)
    await admin.moderate_change(session, change.id, args.decision == "approve")
    print("Change applied" if args.decision == "approve" else "Change rejected")


async def cmd_edit(session: AsyncSession, args: argparse.Namespace) -> None:
    event = await find(session, Event, args.id)
    value: object = args.value or None
    if value and args.field in ("starts_at", "ends_at", "registration_deadline"):
        value = parse_datetime(args.value, DISPLAY_TIMEZONE.key)
        if value is None:
            raise BadRequest("Expected a date like 2027-03-14T09:00 (Algiers time)")
    event = await admin.edit_field(session, event.id, args.field, value)
    print(f"{args.field} = {clean(getattr(event, args.field))}")


async def cmd_feature(session: AsyncSession, args: argparse.Namespace) -> None:
    event = await find(session, Event, args.id)
    await admin.set_featured(session, event.id, args.state == "on")
    print("Featured" if args.state == "on" else "No longer featured")


async def cmd_reports(session: AsyncSession, args: argparse.Namespace) -> None:
    reports = await admin.list_reports(session, args.limit)
    for report in reports:
        print(f"{short(report.id)}  {report.reason}  {clean(report.event.title)}")
        print(f"          event {short(report.event_id)}: {clean(report.message or '-')}")
    print(f"{len(reports)} open report(s)")


async def cmd_report_close(session: AsyncSession, args: argparse.Namespace) -> None:
    report = await find(session, EventReport, args.id)
    await admin.close_report(session, report.id)
    print("Report closed")


def print_import(event: Event, doubts: list[str]) -> None:
    print_event(event)
    for doubt in doubts:
        print(f"          ? {clean(doubt)}")
    print("In moderation: review it, then publish")


async def cmd_poster(session: AsyncSession, args: argparse.Namespace) -> None:
    try:
        size = args.file.stat().st_size
        image = args.file.read_bytes() if size <= imports.MAX_IMAGE else b""
    except OSError as exc:
        raise BadRequest(f"Cannot read file: {args.file}") from exc
    if size > imports.MAX_IMAGE:
        raise BadRequest("Image must be 5 MB or less")
    print_import(*await imports.import_poster(session, image, args.caption, args.source_url))


async def cmd_link(session: AsyncSession, args: argparse.Namespace) -> None:
    print_import(*await imports.import_link(session, args.url))


def web_url(value: str) -> str:
    if not value.lower().startswith(("http://", "https://")):
        raise argparse.ArgumentTypeError("expected an http(s) address")
    return value


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="hackglobe", description="HackGlobe administration")
    commands = parser.add_subparsers(required=True, metavar="command")

    def add(name: str, handler, help_: str, *ids: str) -> argparse.ArgumentParser:
        command = commands.add_parser(name, help=help_)
        command.set_defaults(handler=handler)
        for id_ in ids:
            command.add_argument(id_)
        return command

    add("sources", cmd_sources, "list the sources")
    source = add("source-add", cmd_source_add, "add a source")
    source.add_argument("url")
    source.add_argument("--name", required=True)
    source.add_argument("--country", type=str.upper, help="two-letter code, e.g. DZ")
    source.add_argument("--follow", help="follow the links containing this text")
    source.add_argument("--kind", choices=[k.value for k in SourceKind], default="web")
    source.add_argument("--organizer")
    source.add_argument("--trusted", action="store_true", help="publish without moderation")
    several = add("sources-import", cmd_sources_import, "add the sources of a CSV file")
    several.add_argument("file", type=Path)
    checked = add("events-import", cmd_events_import, "publish a list of verified events (CSV)")
    checked.add_argument("file", type=Path)
    setting = add("source-set", cmd_source_set, "change the state of a source", "id")
    setting.add_argument("action", choices=["trust", "untrust", "pause", "resume"])
    add("source-check", cmd_source_check, "visit a source now", "id")

    events = add("events", cmd_events, "list the events with a status")
    events.add_argument("--status", choices=[s.value for s in EventStatus], default="pending")
    events.add_argument("--limit", type=int, default=50)
    add("show", cmd_show, "show a full record", "id")
    add("approve", cmd_approve, "publish an event", "id")
    add("reject", cmd_reject, "reject an event", "id")
    add("merge", cmd_merge, "merge a duplicate into another record", "id", "into")

    changes = add("changes", cmd_changes, "list the pending changes")
    changes.add_argument("--limit", type=int, default=50)
    change = add("change", cmd_change, "approve or reject a change", "id")
    change.add_argument("decision", choices=["approve", "reject"])

    edit = add("edit", cmd_edit, "correct a field (empty value = clear)", "id", "field")
    edit.add_argument("value")
    feature = add("feature", cmd_feature, "feature an event", "id")
    feature.add_argument("state", choices=["on", "off"])
    reports = add("reports", cmd_reports, "list the reports")
    reports.add_argument("--limit", type=int, default=50)
    add("report-close", cmd_report_close, "close a report", "id")

    more = add("details", cmd_details, "complete records from the official sites")
    more.add_argument("--limit", type=int, default=5)

    poster = add("poster", cmd_poster, "import a poster")
    poster.add_argument("file", type=Path)
    poster.add_argument("--caption", help="caption of the post")
    poster.add_argument("--source-url", type=web_url, help="link to the post")
    link = add("link", cmd_link, "import an event from a page")
    link.add_argument("url", type=web_url)
    return parser


async def main(argv: list[str]) -> int:
    args = build_parser().parse_args(argv)
    try:
        async with SessionLocal() as session:
            await args.handler(session, args)
        return 0
    except AppError as exc:
        print(f"Error: {exc.message}", file=sys.stderr)
        for doubt in (exc.extra_details or {}).get("doubts", []):
            print(f"  ? {clean(doubt)}", file=sys.stderr)
    except ValidationError as exc:
        for error in exc.errors():
            field = ".".join(str(p) for p in error["loc"])
            print(f"Error: {field}: {error['msg']}", file=sys.stderr)
    except (SQLAlchemyError, OSError) as exc:
        print(f"Error: database unreachable, run make up ({type(exc).__name__})", file=sys.stderr)
    finally:
        await engine.dispose()
    return 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1:])))
