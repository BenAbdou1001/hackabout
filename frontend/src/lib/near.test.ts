import { expect, it } from "vitest";
import { cityAround, cityKey, countriesAround, distance, readCity, searchCities } from "./cities";
import { readFilters } from "./filters";
import { weekendOf } from "./weekend";

it("measures distances", () => {
  const paris = readCity("FR-Paris")!;
  const london = readCity("GB-London")!;
  expect(distance(paris, london)).toBeGreaterThan(330);
  expect(distance(paris, london)).toBeLessThan(355);
});

it("finds the city of a visitor", () => {
  expect(cityKey(cityAround({ lat: 48.89, lon: 2.24 }))).toBe("FR-Paris");
  expect(cityAround({ lat: 36.75, lon: 3.06 }).country).toBe("DZ");
  // In the middle of the Atlantic.
  expect(cityAround({ lat: 30, lon: -40 }).name).toBeTruthy();
  expect(readCity("FR-Nowhereville")).toBeNull();
  expect(readCity("?")).toBeNull();
});

it("looks across borders", () => {
  const geneva = readCity("CH-Geneva")!;
  expect(countriesAround(geneva, 50)).toEqual(expect.arrayContaining(["CH", "FR"]));
  expect(countriesAround(geneva, 50)).not.toContain("DE");
});

it("suggests the largest cities first", () => {
  expect(cityKey(searchCities("pari")[0]!)).toBe("FR-Paris");
  expect(searchCities("p")).toEqual([]);
});

it("replaces the region and the country by the city", () => {
  expect(readFilters({ near: "FR-Paris", country: "DE", type: "meetup" })).toEqual({
    near: "FR-Paris",
    type: "meetup",
  });
  expect(readFilters({ within: "50", view: "map" })).toEqual({});
});

it("finds the weekend", () => {
  const days = (now: string) => weekendOf(new Date(now)).map((d) => d.toISOString().slice(0, 10));
  expect(days("2026-12-23T10:00:00Z")).toEqual(["2026-12-26", "2026-12-27"]);
  expect(days("2026-12-26T10:00:00Z")).toEqual(["2026-12-26", "2026-12-27"]);
  expect(days("2026-12-27T23:00:00Z")).toEqual(["2026-12-26", "2026-12-27"]);
  expect(days("2026-12-28T00:00:00Z")).toEqual(["2027-01-02", "2027-01-03"]);
});
