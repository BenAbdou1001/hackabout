import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { brandOf, byFame } from "./brands";

const at = (registration_url: string | null, starts_at = "2027-11-08T00:00:00Z") => ({
  registration_url,
  starts_at,
});

it("puts the most famous events first", () => {
  const unknown = at("https://small.test/");
  const ces = at("https://www.ces.tech/");
  const summit = at("https://websummit.com/");
  expect(byFame([unknown, ces, at(null), summit])).toEqual([summit, ces, unknown, at(null)]);
});

it("only uses the logo of the event itself, for the right year", () => {
  const brand = brandOf(at("https://websummit.com/"));
  expect(brand && existsSync(`public/logos/${brand.logo}`)).toBe(true);
  expect(brandOf(at("https://websummit.com/", "2028-11-06T00:00:00Z"))).toBeNull();
  // Another event of the same family.
  expect(brandOf(at("https://qatar.websummit.com/"))).toBeNull();
  expect(brandOf(at("not an address"))).toBeNull();
});
