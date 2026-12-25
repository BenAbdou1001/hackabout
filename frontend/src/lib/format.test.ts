import { describe, expect, it } from "vitest";
import { formatAudience, formatDates, formatPlace, formatPrice, foundOn, toView } from "./format";
import type { ApiEvent } from "./types";

const now = new Date("2026-12-25T12:00:00Z");
const algeria = { code: "DZ", name: "Algeria", region: "africa", subregion: "North Africa" };
const event: ApiEvent = {
  id: "1",
  slug: "a",
  title: "A",
  type: "ctf",
  status: "published",
  starts_at: "2027-01-14T09:00:00Z",
  ends_at: null,
  format: "onsite",
  country: algeria,
  city: "Oran",
  is_free: null,
  price: null,
  currency: null,
  registration_url: null,
  eligibility: null,
  open_to_all: null,
  source_url: "https://example.com",
};

describe("formatDates", () => {
  it.each([
    ["2026-12-26T09:00:00Z", null, null, "Sat 26 Dec"],
    ["2026-12-26T00:00:00Z", "2026-12-27T00:00:00Z", null, "26–27 Dec"],
    ["2026-12-26T00:00:00Z", "2027-01-02T00:00:00Z", null, "26 Dec–2 Jan"],
    ["2027-12-01T00:00:00Z", "2027-12-03T00:00:00Z", null, "1–3 Dec 2027"],
    ["2026-01-01T00:00:00Z", "2027-03-31T00:00:00Z", null, "Until 31 Mar"],
    ["2026-12-20T00:00:00Z", "2027-12-31T00:00:00Z", null, "Until 31 Dec 2027"],
    // An end before the start is ignored.
    ["2027-03-23T00:00:00Z", "2026-03-24T00:00:00Z", null, "Tue 23 Mar"],
    // 01:00 UTC is still the evening before in New York, and already the 14th in Tokyo.
    ["2027-01-15T01:00:00Z", null, "US", "Thu 14 Jan"],
    ["2027-01-13T23:00:00Z", null, "JP", "Thu 14 Jan"],
    // A day without a time never moves.
    ["2027-01-14T00:00:00Z", null, "US", "Thu 14 Jan"],
    [null, null, null, "Date not specified"],
  ])("%s to %s in %s", (start, end, code, text) => {
    expect(formatDates(start, end, code, now)).toBe(text);
  });
});

it("never makes up a price", () => {
  expect(formatPrice({ is_free: true, price: null, currency: null })).toBe("Free");
  expect(formatPrice({ is_free: null, price: null, currency: null })).toBe("Price not specified");
  expect(formatPrice({ is_free: false, price: null, currency: null })).toBe("Paid");
  expect(formatPrice({ is_free: false, price: "49.00", currency: "EUR" })).toBe("€49");
  expect(formatPrice({ is_free: false, price: "49.50", currency: "??" })).toBe("?? 49.5");
});

it("says who can attend", () => {
  expect(formatAudience({ eligibility: "Students", open_to_all: false })).toBe("Students");
  expect(formatAudience({ eligibility: null, open_to_all: false })).toBe("Restricted access");
  expect(formatAudience({ eligibility: null, open_to_all: null })).toBe("Audience not specified");
});

it("does not repeat a city that is also the country", () => {
  const country = { ...algeria, code: "SG", name: "Singapore" };
  expect(formatPlace({ format: "onsite", city: "Singapore", country })).toBe("in Singapore");
});

it("prepares an event for display", () => {
  expect(toView(event, now)).toMatchObject({
    what: "CTF in Oran, Algeria",
    where: "Oran",
    registerUrl: "https://example.com",
  });
  const cancelled = toView({ ...event, status: "cancelled" }, now);
  expect(cancelled).toMatchObject({ cancelled: true, price: "Cancelled", registerUrl: null });
  expect(toView({ ...event, format: "online" }, now).what).toBe("CTF, online");
});

it("credits the list where the event was found", () => {
  const link = "https://yatslist.com/hackathons/h/a1/";
  expect(foundOn({ source_url: link, registration_url: "https://hack.test/" })).toEqual({
    name: "Yat's List (yatslist.com)",
    url: link,
  });
  expect(foundOn({ source_url: link, registration_url: null })).toBeNull();
  expect(
    foundOn({ source_url: "https://hack.test/a", registration_url: "https://www.hack.test/" }),
  ).toBeNull();
});
