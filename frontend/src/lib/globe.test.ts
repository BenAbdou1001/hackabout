import { expect, it } from "vitest";
import { aimAt, between, centerFor, drawLand, landBeside, LANDS, RADIUS, spotOn, START, turned } from "./globe";

const get = (code: string) => LANDS.find((l) => l.code === code)!;

it("shows what is in front and hides what is behind", () => {
  expect(drawLand(START, get("DZ"))).toMatch(/^M.*Z$/);
  expect(drawLand(START, get("NZ"))).toBe("");
  expect(spotOn(START, get("NZ"))).toBeNull();
});

it("never draws outside the globe, whichever way it turns", () => {
  for (let lon = -180; lon < 180; lon += 30) {
    for (const lat of [-55, 0, 60]) {
      for (const land of LANDS) {
        const d = drawLand({ lon, lat }, land);
        expect(d).not.toContain("NaN");
        for (const [, x, y] of d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) {
          expect(Math.hypot(Number(x), Number(y)), land.code).toBeLessThan(RADIUS + 5);
        }
      }
    }
  }
});

it("brings a country where it is asked", () => {
  for (const code of ["DZ", "US", "IN", "AU"]) {
    const spot = spotOn(centerFor(get(code), -0.1, 0.1), get(code))!;
    expect(spot.x / RADIUS, code).toBeCloseTo(-0.1, 1);
    expect(spot.y / RADIUS, code).toBeCloseTo(-0.1, 1);
  }
});

it("turns by the shortest way", () => {
  expect(between({ lon: 170, lat: 0 }, { lon: -170, lat: 10 }, 0.5)).toEqual({ lon: -180, lat: 5 });
  expect(turned({ lon: 175, lat: 50 }, 10, 90)).toEqual({ lon: -175, lat: 60 });
});

it("helps to aim at small countries with events", () => {
  const center = centerFor(get("SG"), 0, 0);
  const at = spotOn(center, get("SG"))!;
  expect(aimAt(center, new Map([["SG", 3]]), at.x + 10, at.y, 14, null)).toBe("SG");
  expect(aimAt(center, new Map(), at.x + 10, at.y, 14, "MY")).toBe("MY");
});

it("moves with the arrow keys", () => {
  expect(landBeside(get("DZ"), "ArrowRight", LANDS).lon).toBeGreaterThan(get("DZ").lon);
  expect(landBeside(get("DZ"), "ArrowUp", LANDS).lat).toBeGreaterThan(get("DZ").lat);
});
