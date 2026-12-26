import { describe, expect, it } from "vitest";
import {
  aim,
  between,
  clampView,
  fitBox,
  HOME,
  neighbor,
  toPieces,
  toPixels,
  toUnits,
  WORLD,
  ZONES,
  zoomAt,
} from "@/components/map/world";
import { drawWindow, locate, simplify, spotOf, viewOf } from "./geo";
import { AREA, areaView } from "./areas";
import { areaPicture, cityPicture } from "./pictures";
import { countriesOf, REGIONS } from "./regions";
import { tone, TONES } from "./tones";

const size = { width: 390, height: 440 };
const pieces = toPieces([{ code: "DZ", name: "Algeria", events: 7 }]);
const get = (code: string) => pieces.find((p) => p.code === code)!;

it("darkens with the number of events", () => {
  expect([0, 1, 2, 3, 6, 7, 15, 16, 40, 41].map((n) => TONES.indexOf(tone(n) as never))).toEqual([
    0, 1, 1, 2, 2, 3, 3, 4, 4, 5,
  ]);
});

it("counts North Africa in two regions", () => {
  const countries = [
    { code: "DZ", name: "", region: "africa", subregion: "North Africa", upcoming_events: 7 },
    { code: "QA", name: "", region: "middle_east", subregion: "Gulf", upcoming_events: 2 },
  ];
  expect(countriesOf("africa", countries)).toHaveLength(1);
  expect(countriesOf("mena", countries)).toHaveLength(2);
});

describe("map view", () => {
  it("never shows anything beyond the map", () => {
    for (const k of [0.2, 1, 3, 50]) {
      for (const shift of [-1e6, 1e6]) {
        const view = clampView({ k, x: shift, y: shift }, size);
        const [left, top] = toPixels(0, 0, view, size);
        const [right, bottom] = toPixels(WORLD.width, WORLD.height, view, size);
        expect(Math.max(left, top)).toBeLessThanOrEqual(0.001);
        expect(right).toBeGreaterThanOrEqual(size.width - 0.001);
        expect(bottom).toBeGreaterThanOrEqual(size.height - 0.001);
      }
    }
  });

  it("zooms around the pointer", () => {
    const [ux, uy] = toUnits(200, 220, size);
    const view = zoomAt(HOME, 2, ux, uy, size);
    const [px, py] = toPixels(ux, uy, view, size);
    expect([px, py]).toEqual([expect.closeTo(200), expect.closeTo(220)]);
  });

  it("flies to every part of the world", () => {
    for (const { name, box } of ZONES) {
      const view = fitBox(box, { width: 1440, height: 690 });
      expect(view.k, name).toBeGreaterThan(1.4);
      const middle = between(HOME, view, 0.5);
      expect(middle.k).toBeGreaterThan(1);
      expect(middle.k).toBeLessThan(view.k);
      const end = between(HOME, view, 1);
      expect(end.x).toBeCloseTo(view.x);
      expect(end.y).toBeCloseTo(view.y);
    }
  });

  it("helps to aim at small countries", () => {
    const some = toPieces([
      { code: "SG", name: "Singapore", events: 3 },
      { code: "FR", name: "France", events: 3 },
    ]);
    const sg = some.find((p) => p.code === "SG")!;
    // In the sea next to it, or on its big neighbor.
    expect(aim(some, sg.x + 12, sg.y, 1, null)).toBe("SG");
    expect(aim(some, sg.x + 5, sg.y, 1, "MY")).toBe("SG");
    expect(aim(some, sg.x + 60, sg.y + 60, 1, "ID")).toBe("ID");
    // A country without events never takes the place of the one under the pointer.
    const va = some.find((p) => p.code === "SM");
    if (va) expect(aim(some, va.x, va.y, 1, "IT")).toBe("IT");
  });

  it("moves with the arrow keys", () => {
    expect(neighbor(get("DZ"), "ArrowRight", pieces).x).toBeGreaterThan(get("DZ").x);
    expect(neighbor(get("DZ"), "ArrowUp", pieces).y).toBeLessThan(get("DZ").y);
  });
});

describe("drawing", () => {
  it("knows every country of the map", () => {
    expect(pieces.filter((p) => !p.d || !spotOf(p.code)).map((p) => p.code)).toEqual([]);
    expect(spotOf("ZZ")).toBeNull();
  });

  it("frames the main land of a country, with what is near", () => {
    // Without Alaska, the United States fit between Florida and the Canadian border.
    expect(viewOf("US", 100, 100)!.lat).toBeLessThan(40);
    expect(viewOf("NO", 100, 100)!.lat).toBeLessThan(68);
    expect(viewOf("MY", 100, 100)!.lon).toBeGreaterThan(105);
    expect(viewOf("MY", 100, 100)!.lon).toBeLessThan(112);
  });

  it("shows a country with its neighbors", () => {
    const codes = drawWindow(viewOf("DZ", 440, 196)!, 440, 196).map((s) => s.code);
    expect(codes).toEqual(expect.arrayContaining(["DZ", "TN", "MA"]));
  });

  it("puts the pin of a country inside it", () => {
    const spot = spotOf("DZ")!;
    expect(spot.lon).toBeGreaterThan(-3);
    expect(spot.lon).toBeLessThan(8);
    expect(spot.lat).toBeGreaterThan(22);
    expect(spot.lat).toBeLessThan(35);
    const view = areaView("DZ")!;
    const [x, y] = locate(view, spot.lon, spot.lat);
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(AREA.width);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(AREA.height);
  });

  it("draws the maps next to the lists", () => {
    for (const key of ["world", ...REGIONS.map((r) => r.id), "DZ"]) {
      expect(areaPicture(key), key).toContain("<path");
    }
    expect(areaPicture("nope")).toBeNull();
    expect(cityPicture("FR", 2.35, 48.85, 50)).toContain("<path");
    expect(cityPicture("FR", NaN, 48.85, 50)).toBeNull();
    expect(cityPicture("<x>", 2.35, 48.85, 50)).toBeNull();
  });

  it("keeps the corners when simplifying", () => {
    expect(simplify([[0, 0], [5, 0.01], [10, 0], [10, 10]], 0.5)).toEqual([[0, 0], [10, 0], [10, 10]]);
  });
});
