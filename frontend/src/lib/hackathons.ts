import type { EventDetails, EventView } from "./types";
import { formatDays, localDay, toView } from "./format";

const DAY = 86_400_000;

export type HackathonView = EventView & {
  /** "31 Dec", null when the source does not give it. */
  deadline: string | null;
  /** Days left to register, today is 0. */
  left: number | null;
  prizes: string | null;
};

/** One of each in turn, so that no part of the world hides the others. */
export const PLACES = ["africa", "middle_east", "europe", "asia", "americas", "oceania"];

/** Hackathons you can still join, from every part of the world, in order of date. */
export function pickHackathons(events: EventDetails[], count: number, now = new Date()): EventDetails[] {
  const today = new Date(now).setUTCHours(0, 0, 0, 0);
  const open = [...new Map(events.map((e) => [e.id, e])).values()]
    .filter(
      (e) =>
        e.status === "published" &&
        e.starts_at !== null &&
        Date.parse(e.starts_at) >= today &&
        (e.registration_deadline === null || Date.parse(e.registration_deadline) >= today),
    )
    .toSorted((a, b) => a.starts_at!.localeCompare(b.starts_at!));
  const picked = new Set<EventDetails>();
  const countries = new Set<string>();
  for (let size = -1; picked.size < count && picked.size > size; ) {
    size = picked.size;
    for (const place of PLACES) {
      const left = open.filter((e) => e.country?.region === place && !picked.has(e));
      // The next one, in a country that is not there yet if possible.
      const next = left.find((e) => !countries.has(e.country!.code)) ?? left[0];
      if (!next || picked.size === count) continue;
      picked.add(next);
      countries.add(next.country!.code);
    }
  }
  // Online ones without a country only fill what is left.
  for (const event of open) if (picked.size < count) picked.add(event);
  // By the day on the card, which is the one of the country.
  const day = (e: EventDetails) => localDay(e.starts_at!, e.country?.code ?? null);
  return [...picked].sort((a, b) => day(a).localeCompare(day(b)));
}

export function toHackathon(event: EventDetails, now = new Date()): HackathonView {
  const end = event.registration_deadline;
  const country = event.country?.code ?? null;
  // In the time zone of the event, like the date next to it.
  const day = (iso: string) => Date.parse(localDay(iso, country));
  return {
    ...toView(event, now),
    deadline: end && formatDays(end, null, country, now),
    left: end ? Math.round((day(end) - day(now.toISOString())) / DAY) : null,
    prizes: event.prizes?.trim().replace(/\s*\n\s*/g, ", ") || null,
  };
}

export function timeLeft(days: number): string {
  if (days <= 0) return "last day";
  return days === 1 ? "1 day left" : `${days} days left`;
}
