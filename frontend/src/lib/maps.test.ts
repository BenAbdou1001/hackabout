import { describe, expect, it } from "vitest";
import {
  clampView,
  focusOn,
  HOME,
  neighbor,
  toPieces,
  toPixels,
  toUnits,
  WORLD,
  zoomAt,
} from "@/components/map/world";
import { drawWindow, silhouette, simplify, viewOf } from "./geo";
import { piecePicture } from "./pictures";
import { countEvents } from "./regions";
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
  expect(countEvents("africa", countries)).toBe(7);
  expect(countEvents("mena", countries)).toBe(9);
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

  it("brings a country hidden on a phone into view", () => {
    for (const code of ["JP", "SG", "BR", "DZ"]) {
      const piece = get(code);
      const [x, y] = toPixels(piece.x, piece.y, focusOn(piece, HOME, size), size);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(size.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(size.height);
    }
  });

  it("moves with the arrow keys", () => {
    expect(neighbor(get("DZ"), "ArrowRight", pieces).x).toBeGreaterThan(get("DZ").x);
    expect(neighbor(get("DZ"), "ArrowUp", pieces).y).toBeLessThan(get("DZ").y);
  });
});

describe("drawing", () => {
  it("knows every country of the map", () => {
    expect(pieces.filter((p) => !p.d || !silhouette(p.code, 104)).map((p) => p.code)).toEqual([]);
    expect(silhouette("ZZ", 104)).toBeNull();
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

  it("draws a piece for every country code, even without a shape on the map", () => {
    expect(piecePicture("DZ")).not.toBe(piecePicture("WORLD"));
    expect(piecePicture("RE")).toBe(piecePicture("WORLD"));
    expect(piecePicture("nope")).toBeNull();
  });

  it("keeps the corners when simplifying", () => {
    expect(simplify([[0, 0], [5, 0.01], [10, 0], [10, 10]], 0.5)).toEqual([[0, 0], [10, 0], [10, 10]]);
  });
});
