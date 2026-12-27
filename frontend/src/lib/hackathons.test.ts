import { expect, it } from "vitest";
import { pickHackathons, timeLeft, toHackathon } from "./hackathons";
import type { EventDetails } from "./types";

const now = new Date("2026-12-27T10:00:00Z");
const REGION: Record<string, string> = { FR: "europe", DZ: "africa", NG: "africa", US: "americas" };
const make = (id: string, code: string | null, day: string, more: Partial<EventDetails> = {}) =>
  ({
    id,
    slug: id,
    title: id,
    type: "hackathon",
    status: "published",
    starts_at: `${day}T00:00:00Z`,
    ends_at: null,
    format: code ? "onsite" : "online",
    country: code ? { code, name: code, region: REGION[code] ?? "", subregion: "" } : null,
    registration_deadline: null,
    prizes: null,
    ...more,
  }) as EventDetails;

it("keeps the ones you can still join", () => {
  const events = [
    make("closed", "FR", "2026-12-30", { registration_deadline: "2026-12-26T00:00:00Z" }),
    make("started", "FR", "2026-12-20"),
    make("cancelled", "FR", "2026-12-30", { status: "cancelled" }),
    make("today", "FR", "2026-12-30", { registration_deadline: "2026-12-27T00:00:00Z" }),
  ];
  expect(pickHackathons(events, 8, now).map((e) => e.id)).toEqual(["today"]);
});

it("takes from every part of the world, in order of date", () => {
  const events = [
    make("online", null, "2026-12-28"),
    make("us1", "US", "2026-12-29"),
    make("us2", "US", "2026-12-30"),
    make("ng1", "NG", "2027-01-10"),
    make("ng2", "NG", "2027-01-12"),
    make("fr", "FR", "2027-01-15"),
    make("dz", "DZ", "2027-01-20"),
  ];
  const pick = (count: number) => pickHackathons([...events, ...events], count, now).map((e) => e.id);
  expect(pick(3)).toEqual(["us1", "ng1", "fr"]);
  expect(pick(4)).toEqual(["us1", "ng1", "fr", "dz"]);
  expect(pick(20)).toHaveLength(7);
});

it("counts the days left where the event is", () => {
  // Already the 28th in Taiwan.
  const taiwan = make("t", "TW", "2026-12-28", { registration_deadline: "2026-12-27T17:00:00Z", prizes: "First: 10\nSecond: 5" });
  expect(toHackathon(taiwan, now)).toMatchObject({ deadline: "28 Dec", left: 1, prizes: "First: 10, Second: 5" });
  expect([0, 1, 4].map(timeLeft)).toEqual(["last day", "1 day left", "4 days left"]);
});
