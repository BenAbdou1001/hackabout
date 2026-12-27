import { getCountry } from "countries-and-timezones";
import type { ApiEvent, CountryWithCount, EventView } from "./types";

export const TYPES: Record<string, string> = {
  hackathon: "Hackathon",
  conference: "Conference",
  meetup: "Meetup",
  workshop: "Workshop",
  ctf: "CTF",
  bootcamp: "Bootcamp",
  startup_weekend: "Startup weekend",
  other: "Event",
};

// Countries with several time zones: a central one keeps evening events on the right day.
const CENTRAL_ZONES: Record<string, string> = {
  US: "America/Chicago",
  CA: "America/Winnipeg",
  BR: "America/Sao_Paulo",
  AU: "Australia/Adelaide",
  RU: "Europe/Moscow",
  MX: "America/Mexico_City",
  ID: "Asia/Jakarta",
};

/** Time zones of a country, the most useful one first. */
export function zonesOf(countryCode: string | null): string[] {
  const zones = (countryCode && getCountry(countryCode)?.timezones) || [];
  const central = countryCode ? CENTRAL_ZONES[countryCode] : undefined;
  return central ? [central, ...zones.filter((z) => z !== central)] : [...zones];
}

/** Midnight UTC means the source gave a day without a time. */
export const isDayOnly = (iso: string) => new Date(iso).getTime() % 86_400_000 === 0;

/** The day it is there, as 2026-12-31. */
export function localDay(iso: string, countryCode: string | null): string {
  const zone = isDayOnly(iso) ? "UTC" : (zonesOf(countryCode)[0] ?? "UTC");
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, dateStyle: "short" }).format(new Date(iso));
}

type Day = { year: number; month: string; day: number; weekday: string };

function toDay(iso: string, countryCode: string | null, long = false): Day {
  const date = new Date(iso);
  // Never shift a day without a time.
  const zone = isDayOnly(iso) ? "UTC" : (zonesOf(countryCode)[0] ?? "UTC");
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    weekday: "short",
    day: "numeric",
    month: long ? "long" : "short",
    year: "numeric",
  }).formatToParts(date);
  const read = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(read("year")),
    month: long ? read("month") : read("month").slice(0, 3),
    day: Number(read("day")),
    weekday: read("weekday"),
  };
}

/** "Sat 26 Dec", "26–27 Dec", "26 Dec–2 Jan", "Until 31 Mar" once under way; with the year when it is far away. */
export function formatDates(
  startsAt: string | null,
  endsAt: string | null,
  countryCode: string | null,
  now = new Date(),
): string {
  if (!startsAt) return "Date not specified";
  const start = toDay(startsAt, countryCode);
  // An end before the start is a mistake of the source: ignore it.
  const end = endsAt && endsAt >= startsAt ? toDay(endsAt, countryCode) : start;
  const sameDay = start.year === end.year && start.month === end.month && start.day === end.day;
  const today = now.toISOString().slice(0, 10);
  if (!sameDay && startsAt.slice(0, 10) < today && endsAt && endsAt.slice(0, 10) >= today) {
    const late = new Date(endsAt).getTime() - now.getTime() > 300 * 86_400_000;
    return `Until ${end.day} ${end.month}${late ? ` ${end.year}` : ""}`;
  }
  const far = Math.abs(new Date(startsAt).getTime() - now.getTime()) > 300 * 86_400_000;
  const year = far ? ` ${end.year}` : "";
  if (start.year === end.year && start.month === end.month) {
    return start.day === end.day
      ? `${start.weekday} ${start.day} ${start.month}${year}`
      : `${start.day}–${end.day} ${start.month}${year}`;
  }
  return `${start.day} ${start.month}–${end.day} ${end.month}${year}`;
}

/** "14 Jan", "26–28 Jan": rows of a country, where the date replaces the map piece. */
export function formatDays(...args: Parameters<typeof formatDates>): string {
  return formatDates(...args).replace(/^[A-Z][a-z]{2} (?=\d)/, "");
}

/** "27–30 January 2027", with the time when we are sure of it. */
export function formatLongDates(
  startsAt: string | null,
  endsAt: string | null,
  countryCode: string | null,
): string {
  if (!startsAt) return "Not specified";
  const start = toDay(startsAt, countryCode, true);
  const end = endsAt && endsAt >= startsAt ? toDay(endsAt, countryCode, true) : start;
  const last = `${end.day} ${end.month} ${end.year}`;
  if (start.year !== end.year) return `${start.day} ${start.month} ${start.year} – ${last}`;
  if (start.month !== end.month) return `${start.day} ${start.month} – ${last}`;
  return start.day === end.day ? last : `${start.day}–${last}`;
}

/** Only where the country has a single time zone: anywhere else we would be guessing. */
export function formatTime(startsAt: string | null, countryCode: string | null): string | null {
  const zones = zonesOf(countryCode);
  if (!startsAt || isDayOnly(startsAt) || zones.length !== 1) return null;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zones[0],
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(startsAt));
}

export function isOver(event: Pick<ApiEvent, "starts_at" | "ends_at">, now = new Date()): boolean {
  const { starts_at: start, ends_at: end } = event;
  const last = end && start && end >= start ? end : start;
  return last !== null && new Date(last).getTime() < new Date(now).setUTCHours(0, 0, 0, 0);
}

export function formatPrice(event: Pick<ApiEvent, "is_free" | "price" | "currency">): string {
  if (event.is_free) return "Free";
  const amount = Number(event.price);
  if (event.price !== null && amount > 0) {
    if (!event.currency) return amount.toLocaleString("en-GB");
    try {
      return new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: event.currency,
        currencyDisplay: "narrowSymbol",
        minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      }).format(amount);
    } catch {
      return `${event.currency} ${amount.toLocaleString("en-GB")}`;
    }
  }
  return event.is_free === false ? "Paid" : "Price not specified";
}

export function formatAudience(event: Pick<ApiEvent, "eligibility" | "open_to_all">): string {
  if (event.eligibility) return event.eligibility;
  if (event.open_to_all) return "Open to everyone";
  return event.open_to_all === false ? "Restricted access" : "Audience not specified";
}

export function formatPlace(event: Pick<ApiEvent, "format" | "city" | "country">): string {
  if (event.format === "online") return "online";
  const country = event.country?.name;
  if (event.city && country && event.city !== country) return `in ${event.city}, ${country}`;
  const place = event.city ?? country;
  return place ? `in ${place}` : "place not specified";
}

/** Short price of a card; nothing when we do not know. */
const COSTS: Record<string, string | null> = {
  "Price not specified": null,
  "To confirm, check the official site": "To confirm",
};

export function toView(event: ApiEvent, now = new Date()): EventView {
  const online = event.format === "online";
  const cancelled = event.status === "cancelled";
  const type = TYPES[event.type] ?? "Event";
  const where = formatPlace(event);
  const over = isOver(event, now);
  const price =
    event.status === "to_confirm"
      ? "To confirm, check the official site"
      : cancelled
        ? "Cancelled"
        : formatPrice(event);
  return {
    slug: event.slug,
    type: event.type,
    title: event.title,
    countryCode: event.country?.code ?? null,
    online,
    cancelled,
    dates: formatDates(event.starts_at, event.ends_at, event.country?.code ?? null, now),
    days: formatDays(event.starts_at, event.ends_at, event.country?.code ?? null, now),
    what: where.startsWith("in ") ? `${type} ${where}` : `${type}, ${where}`,
    where: event.city ?? (online ? "Online" : (event.country?.name ?? "Place not specified")),
    place: where.replace(/^in /, "").replace(/^[op]/, (c) => c.toUpperCase()),
    cost: COSTS[price] === undefined ? price : COSTS[price],
    price,
    registerUrl: cancelled || over ? null : (event.registration_url ?? event.source_url),
  };
}

// Lists that are not the official site of the event, by the name they go by.
const LISTS: Record<string, string> = {
  "yatslist.com": "Yat's List (yatslist.com)",
  "findhackathons.com": "FindHackathons",
  "hackathons.org.uk": "Hackathons UK",
  "opendata.ch": "Opendata.ch",
};

/** The list where we found the event, to credit it; null when it is the official site itself. */
export function foundOn(
  event: Pick<ApiEvent, "registration_url" | "source_url">,
): { name: string; url: string } | null {
  if (!event.source_url || !event.registration_url) return null;
  const host = new URL(event.source_url).hostname.replace(/^www\./, "");
  if (host === new URL(event.registration_url).hostname.replace(/^www\./, "")) return null;
  return LISTS[host] ? { name: LISTS[host], url: event.source_url } : null;
}

export function plural(count: number, word: string): string {
  return `${count.toLocaleString("en-GB")} ${word}${count === 1 ? "" : "s"}`;
}

/** What a map needs to know of the countries. */
export const toMapCountries = (countries: CountryWithCount[]) =>
  countries.map((c) => ({ code: c.code, name: c.name, events: c.upcoming_events }));
