import { getCountry } from "countries-and-timezones";
import type { ApiEvent, EventView } from "./types";

const TYPES: Record<string, string> = {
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

type Day = { year: number; month: string; day: number; weekday: string };

function toDay(iso: string, countryCode: string | null): Day {
  const date = new Date(iso);
  // Midnight UTC means the source gave a day without a time: never shift it.
  const dayOnly = date.getTime() % 86_400_000 === 0;
  const zone =
    dayOnly || !countryCode
      ? "UTC"
      : (CENTRAL_ZONES[countryCode] ?? getCountry(countryCode)?.timezones[0] ?? "UTC");
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(date);
  const read = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(read("year")),
    month: read("month").slice(0, 3),
    day: Number(read("day")),
    weekday: read("weekday"),
  };
}

/** "Sat 26 Dec", "26–27 Dec", "26 Dec–2 Jan"; with the year when it is far away. */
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
  const far = Math.abs(new Date(startsAt).getTime() - now.getTime()) > 300 * 86_400_000;
  const year = far ? ` ${end.year}` : "";
  if (start.year === end.year && start.month === end.month) {
    return start.day === end.day
      ? `${start.weekday} ${start.day} ${start.month}${year}`
      : `${start.day}–${end.day} ${start.month}${year}`;
  }
  return `${start.day} ${start.month}–${end.day} ${end.month}${year}`;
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

export function toView(event: ApiEvent, now = new Date()): EventView {
  const online = event.format === "online";
  const cancelled = event.status === "cancelled";
  const type = TYPES[event.type] ?? "Event";
  const where = formatPlace(event);
  const price =
    event.status === "to_confirm"
      ? "To confirm, check the official site"
      : cancelled
        ? "Cancelled"
        : formatPrice(event);
  return {
    slug: event.slug,
    title: event.title,
    countryCode: event.country?.code ?? null,
    online,
    cancelled,
    dates: formatDates(event.starts_at, event.ends_at, event.country?.code ?? null, now),
    what: where.startsWith("in ") ? `${type} ${where}` : `${type}, ${where}`,
    where: event.city ?? (online ? "Online" : (event.country?.name ?? "Place not specified")),
    audience: formatAudience(event),
    price,
    registerUrl: cancelled ? null : (event.registration_url ?? event.source_url),
  };
}

export function plural(count: number, word: string): string {
  return `${count.toLocaleString("en-GB")} ${word}${count === 1 ? "" : "s"}`;
}
