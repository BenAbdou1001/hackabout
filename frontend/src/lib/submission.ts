import { fromIso, toIso } from "./zones";
import type { EventDetails } from "./types";

/** Form of an event: texts of the form to the values of the API, and back. */
export type FormValues = Record<string, string>;
export type Payload = Record<string, unknown>;

const TEXTS = [
  "title",
  "type",
  "description",
  "format",
  "city",
  "venue",
  "price_includes",
  "registration_url",
  "eligibility",
  "level",
  "language",
  "prizes",
  "sponsors",
] as const;
const NUMBERS = ["team_min", "team_max", "capacity"] as const;

export function toPayload(values: FormValues, tags: string[], zone: string): Payload {
  const text = (key: string) => values[key]?.trim() || null;
  const out: Payload = {};
  for (const key of TEXTS) out[key] = text(key);
  for (const key of NUMBERS) out[key] = text(key) ? Number(text(key)) : null;
  const online = values.format === "online";
  out.country_code = online ? null : text("country_code");
  if (online) out.city = out.venue = null;
  out.starts_at = toIso(values.start_day ?? "", values.start_time ?? "", zone);
  // An end time without its day means the same day.
  const endDay = values.end_day || (values.end_time ? values.start_day : "");
  out.ends_at = toIso(endDay ?? "", values.end_time ?? "", zone);
  out.registration_deadline = toIso(values.deadline_day ?? "", values.deadline_time ?? "", zone);
  out.is_free = values.cost === "free" ? true : values.cost === "paid" ? false : null;
  const paid = values.cost === "paid" && text("price");
  out.price = paid || null;
  out.currency = paid ? (text("currency")?.toUpperCase() ?? null) : null;
  out.open_to_all =
    values.audience === "everyone" ? true : values.audience === "restricted" ? false : null;
  if (values.audience !== "restricted") out.eligibility = null;
  out.tags = [...tags].sort();
  return out;
}

export function toFormValues(event: EventDetails, zone: string): FormValues {
  const out: FormValues = {};
  for (const key of [...TEXTS, ...NUMBERS]) out[key] = event[key] === null ? "" : String(event[key]);
  out.country_code = event.country?.code ?? "";
  for (const [name, iso] of [
    ["start", event.starts_at],
    ["end", event.ends_at],
    ["deadline", event.registration_deadline],
  ] as const) {
    const { day, time } = fromIso(iso, zone);
    out[`${name}_day`] = day;
    out[`${name}_time`] = time;
  }
  out.cost = event.is_free ? "free" : event.is_free === false || event.price ? "paid" : "";
  out.price = event.price ? String(Number(event.price)) : "";
  out.currency = event.currency ?? "";
  out.audience = event.open_to_all
    ? "everyone"
    : event.open_to_all === false || event.eligibility
      ? "restricted"
      : "";
  return out;
}

/** Only what the person really changed: the rest does not need to be checked again. */
export function changes(before: Payload, after: Payload): Payload {
  return Object.fromEntries(
    Object.entries(after).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key])),
  );
}
