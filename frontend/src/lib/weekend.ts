import type { Choice } from "@/components/Weekend";
import { getEvents, getStartingEvents } from "./api";
import { toView } from "./format";
import type { ApiEvent } from "./types";

const DAY = 86_400_000;
const SHOWN = 6;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const write = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(date);

/** Saturday and Sunday: the ones of now during a weekend, the next ones during the week. */
export function weekendOf(now: Date): [Date, Date] {
  const midnight = new Date(now).setUTCHours(0, 0, 0, 0);
  const day = now.getUTCDay();
  const saturday = midnight + (day === 0 ? -1 : 6 - day) * DAY;
  return [new Date(saturday), new Date(saturday + DAY)];
}

/** What really happens that day: contests open for weeks come last. */
export function byLength<T extends Pick<ApiEvent, "starts_at" | "ends_at" | "format">>(events: T[]): T[] {
  const weight = (e: T) => {
    const days = e.starts_at && e.ends_at ? (Date.parse(e.ends_at) - Date.parse(e.starts_at)) / DAY : 0;
    return Number(days > 4) * 2 + Number(e.format === "online");
  };
  return events.toSorted((a, b) => weight(a) - weight(b));
}

async function between(from: string, to: string): Promise<ApiEvent[]> {
  const page = await getEvents({
    date_from: `${from}T00:00:00Z`,
    date_to: `${to}T23:59:59Z`,
    page_size: "100",
  });
  return page.items.filter((e) => e.status !== "cancelled");
}

export async function loadChoices(big: ApiEvent[], now = new Date()): Promise<Choice[]> {
  const weekend = weekendOf(now);
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const [first, last] = [iso(month), iso(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)))];
  const [saturday, sunday, free, next] = await Promise.all([
    ...weekend.map((d) => between(iso(d), iso(d))),
    getStartingEvents(SHOWN, { is_free: "true" }),
    between(first, last),
  ]);
  const views = (events: ApiEvent[] = []) => events.slice(0, SHOWN).map((e) => toView(e, now));
  const day = (date: Date) => `${write(date, { weekday: "long" })} ${date.getUTCDate()}`;
  const name = write(month, { month: "long", year: "numeric" });
  return [
    {
      name: "This weekend",
      detail: `${day(weekend[0])} and ${day(weekend[1])} ${write(weekend[1], { month: "long" })}`,
      tabs: weekend.map((date, i) => ({
        name: `${write(date, { weekday: "short" })} ${date.getUTCDate()}`,
        href: `/explore?from=${iso(date)}&to=${iso(date)}`,
        events: views(byLength((i ? sunday : saturday) ?? [])),
      })),
    },
    {
      name: "Free to join",
      detail: "The next ones, at no cost",
      tabs: [{ name: "Free", href: "/explore?price=free", events: views(free) }],
    },
    {
      name,
      detail: "What starts next month",
      tabs: [
        {
          name: write(month, { month: "long" }),
          href: `/explore?from=${first}&to=${last}`,
          events: views(byLength((next ?? []).filter((e) => (e.starts_at ?? "") >= first))),
        },
      ],
    },
    {
      name: "Big conferences",
      detail: "The ones the whole industry talks about",
      tabs: [{ name: "Conferences", href: "/explore?type=conference", events: views(big) }],
    },
  ];
}
