import { describe, expect, it } from "vitest";
import { findCity, readableCity } from "./cities";
import { safeNext } from "./client";
import { toApiParams } from "./filters";
import { formatDays, formatLongDates, formatTime, isOver } from "./format";
import { changes, toFormValues, toPayload } from "./submission";
import type { EventDetails } from "./types";
import { fromIso, toIso } from "./zones";

describe("time zones", () => {
  it.each([
    ["2027-01-14", "09:00", "Africa/Algiers", "2027-01-14T08:00:00.000Z"],
    ["2027-07-14", "09:00", "America/New_York", "2027-07-14T13:00:00.000Z"],
    // The clocks change that night in Paris.
    ["2027-03-28", "09:00", "Europe/Paris", "2027-03-28T07:00:00.000Z"],
    ["2027-01-14", "05:45", "Asia/Kathmandu", "2027-01-14T00:00:00.000Z"],
  ])("%s %s in %s", (day, time, zone, iso) => {
    expect(toIso(day, time, zone)).toBe(iso);
  });

  it("goes both ways, and keeps a day without a time", () => {
    expect(fromIso("2027-07-14T13:00:00Z", "America/New_York")).toEqual({
      day: "2027-07-14",
      time: "09:00",
    });
    expect(toIso("2027-07-14", "", "America/New_York")).toBe("2027-07-14T00:00:00.000Z");
    expect(fromIso("2027-07-14T00:00:00Z", "America/New_York").day).toBe("2027-07-14");
    expect(toIso("", "", "UTC")).toBeNull();
  });
});

describe("event form", () => {
  const event = {
    title: "CTF",
    type: "ctf",
    status: "published",
    description: "A",
    format: "onsite",
    country: { code: "DZ", name: "Algeria", region: "africa", subregion: "North Africa" },
    city: "Oran",
    venue: null,
    starts_at: "2027-01-14T08:00:00Z",
    ends_at: null,
    registration_deadline: null,
    is_free: false,
    price: "49.50",
    currency: "EUR",
    price_includes: null,
    registration_url: null,
    eligibility: "Students",
    open_to_all: false,
    level: null,
    language: null,
    team_min: 2,
    team_max: 4,
    capacity: null,
    prizes: null,
    sponsors: null,
  } as unknown as EventDetails;
  const zone = "Africa/Algiers";
  const before = toFormValues(event, zone);

  it("only sends what changed", () => {
    const payload = toPayload(before, ["web"], zone);
    expect(payload).toMatchObject({ starts_at: "2027-01-14T08:00:00.000Z", price: "49.5", team_min: 2 });
    expect(changes(payload, toPayload(before, ["web"], zone))).toEqual({});
    expect(changes(payload, toPayload({ ...before, cost: "free" }, ["web"], zone))).toEqual({
      is_free: true,
      price: null,
      currency: null,
    });
  });

  it("has no place when it is online", () => {
    expect(toPayload({ ...before, format: "online" }, [], zone)).toMatchObject({
      country_code: null,
      city: null,
    });
  });
});

it("reads the filters of an address and ignores the rest", () => {
  const params = toApiParams({
    type: "ctf",
    price: "paid",
    tags: "ai,web,<x>",
    level: "nope",
    from: "2027-01-01",
    to: "yesterday",
    country: "dz",
  });
  expect(params.toString()).toBe(
    "type=ctf&is_free=false&country=DZ&tags=ai&tags=web&date_from=2027-01-01T00%3A00%3A00Z",
  );
});

it.each([
  ["/event/a?b=c", "/event/a?b=c"],
  ["//evil.com", "/"],
  ["/\\evil.com", "/"],
  ["https://evil.com", "/"],
  ["/\t/evil.com", "/"],
  [undefined, "/"],
])("after the login, %s opens %s", (next, page) => {
  expect(safeNext(next)).toBe(page);
});

it("finds a city whatever its spelling", () => {
  expect(findCity("DZ", "Alger")?.lat).toBeCloseTo(36.7, 0);
  expect(findCity("DE", "München (Garching)")?.lon).toBeCloseTo(11.6, 0);
  expect(findCity("DZ", "constructor")).toBeNull();
  expect(readableCity("YE", "صنعاء")).toMatch(/^San/);
  expect(readableCity("DZ", "Alger")).toBe("Alger");
});

it("writes long dates and sure times only", () => {
  expect(formatLongDates("2027-01-27T09:00:00Z", "2027-01-30T17:00:00Z", "DZ")).toBe("27–30 January 2027");
  expect(formatLongDates("2027-01-31T00:00:00Z", "2027-02-01T00:00:00Z", "FR")).toBe("31 January – 1 February 2027");
  expect(formatDays("2026-12-26T00:00:00Z", null, null, new Date("2026-12-25"))).toBe("26 Dec");
  expect(formatTime("2027-01-27T09:00:00Z", "DZ")).toBe("10:00");
  expect(formatTime("2027-01-27T00:00:00Z", "DZ")).toBeNull();
  expect(formatTime("2027-01-27T09:00:00Z", "US")).toBeNull();
});

it("knows when an event is over", () => {
  const now = new Date("2027-01-28T10:00:00Z");
  expect(isOver({ starts_at: "2027-01-27T09:00:00Z", ends_at: "2027-01-28T08:00:00Z" }, now)).toBe(false);
  expect(isOver({ starts_at: "2027-01-27T09:00:00Z", ends_at: "2026-01-28T08:00:00Z" }, now)).toBe(true);
});
