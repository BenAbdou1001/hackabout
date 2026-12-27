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

/** Hackathons you can still join, the next ones first, from as many places as possible. */
export function pickHackathons(events: EventDetails[], count: number, now = new Date()): EventDetails[] {
  const today = new Date(now).setUTCHours(0, 0, 0, 0);
  const open = events
    .filter(
      (e) =>
        e.status === "published" &&
        e.starts_at !== null &&
        Date.parse(e.starts_at) >= today &&
        (e.registration_deadline === null || Date.parse(e.registration_deadline) >= today),
    )
    .toSorted((a, b) => a.starts_at!.localeCompare(b.starts_at!));
  // Two per country at first, online being one more place. The rest only fills the gaps.
  const seen = new Map<string, number>();
  const spread = open.filter((e) => {
    const place = e.format === "online" ? "online" : (e.country?.code ?? "online");
    seen.set(place, (seen.get(place) ?? 0) + 1);
    return seen.get(place)! <= 2;
  });
  const rest = open.filter((e) => !spread.includes(e));
  return [...spread, ...rest]
    .slice(0, count)
    .sort((a, b) => a.starts_at!.localeCompare(b.starts_at!));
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
