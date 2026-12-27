import data from "@/data/globe.json";
import { TONES, tone } from "./tones";

/** The globe of the home page: real countries, seen from far away (orthographic projection). */

export type Center = { lon: number; lat: number };
export type Land = Center & { code: string; size: number; rings: number[][] };
type Point = [x: number, y: number, z: number];

export const RADIUS = 680;
export const LANDS: Land[] = data;
/** Europe and Africa in front, a bit from above: only the top of the globe shows. */
export const START: Center = { lon: 16, lat: 6 };

/** Smaller ones are drawn as a dot: their outline would not even cover a pixel. */
const DOT = 1.3;
const RAD = Math.PI / 180;

/** A country without events stays visible on the white sphere. */
export const landTone = (events: number) => (events ? tone(events) : "#e3eaf8");
export const LEGEND = TONES.slice(1);

/** Between -180 and 180. */
export const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

export function turned(center: Center, lon: number, lat: number): Center {
  return { lon: wrap(center.lon + lon), lat: Math.max(-55, Math.min(60, center.lat + lat)) };
}

/** Halfway there at t = 0.5, by the shortest way around. */
export function between(from: Center, to: Center, t: number): Center {
  return {
    lon: wrap(from.lon + wrap(to.lon - from.lon) * t),
    lat: from.lat + (to.lat - from.lat) * t,
  };
}

/** Where the globe looks to have a place at (x, y), in radii from its middle. */
export function centerFor(place: Center, x: number, y: number): Center {
  const lat = Math.max(-55, Math.min(60, place.lat - Math.asin(y) / RAD));
  const across = Math.max(-1, Math.min(1, x / Math.max(0.2, Math.cos(place.lat * RAD))));
  return { lon: wrap(place.lon - Math.asin(across) / RAD), lat };
}

/** Unit sphere seen from `center`: x to the right, y down, z towards the eye. */
function eye(center: Center) {
  const [sin, cos] = [Math.sin(center.lat * RAD), Math.cos(center.lat * RAD)];
  return (lon: number, lat: number): Point => {
    const [a, b] = [(lon - center.lon) * RAD, lat * RAD];
    const [s, c] = [Math.sin(b), Math.cos(b)];
    const front = c * Math.cos(a);
    return [c * Math.sin(a), -(cos * s - sin * front), sin * s + cos * front];
  };
}

const write = (x: number, y: number) => `${(x * RADIUS).toFixed(1)} ${(y * RADIUS).toFixed(1)}`;

/** The visible part of a ring. Where it goes behind the globe, it follows the edge. */
function ringPath(ring: number[], look: ReturnType<typeof eye>): string {
  let d = "";
  let first: Point | null = null;
  let left: Point | null = null;
  const line = (p: Point) => {
    if (left) {
      const sweep = left[0] * p[1] - left[1] * p[0] > 0 ? 1 : 0;
      d += `A${RADIUS} ${RADIUS} 0 0 ${sweep} ${write(p[0], p[1])}`;
      left = null;
    } else d += `${d ? "L" : "M"}${write(p[0], p[1])}`;
    first ??= p;
  };
  const edge = (a: Point, b: Point): Point => {
    const t = a[2] / (a[2] - b[2]);
    const [x, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const length = Math.hypot(x, y) || 1;
    return [x / length, y / length, 0];
  };
  let before = look(ring[ring.length - 2]!, ring[ring.length - 1]!);
  for (let i = 0; i < ring.length; i += 2) {
    const point = look(ring[i]!, ring[i + 1]!);
    if (before[2] >= 0 !== point[2] >= 0) {
      const at = edge(before, point);
      line(at);
      if (point[2] < 0) left = at;
    }
    if (point[2] >= 0) line(point);
    before = point;
  }
  if (!first) return "";
  // The ring ended behind the globe: come back along the edge.
  if (left) line(first);
  return `${d}Z`;
}

/** The place of a country on the drawing, or null when it is behind. */
export function spotOn(center: Center, land: Center): { x: number; y: number } | null {
  const [x, y, z] = eye(center)(land.lon, land.lat);
  return z > 0.12 ? { x: x * RADIUS, y: y * RADIUS } : null;
}

export function drawLand(center: Center, land: Land): string {
  const look = eye(center);
  if (land.size < DOT) {
    const [x, y, z] = look(land.lon, land.lat);
    if (z < 0.05) return "";
    const r = 4;
    return `M${(x * RADIUS - r).toFixed(1)} ${(y * RADIUS).toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  }
  return land.rings.map((ring) => ringPath(ring, look)).join("");
}

/** Meridians and parallels, every 20 degrees. */
export function drawLines(center: Center): string {
  const look = eye(center);
  let d = "";
  const add = (points: Point[]) => {
    let pen = false;
    for (const [x, y, z] of points) {
      if (z > 0) d += `${pen ? "L" : "M"}${write(x, y)}`;
      pen = z > 0;
    }
  };
  const steps = (from: number, to: number) =>
    Array.from({ length: (to - from) / 5 + 1 }, (_, i) => from + i * 5);
  for (let lon = -180; lon < 180; lon += 20) add(steps(-80, 80).map((lat) => look(lon, lat)));
  for (let lat = -80; lat <= 80; lat += 20) add(steps(-180, 180).map((lon) => look(lon, lat)));
  return d;
}

/** The country meant by a press: small ones attract it, nobody can aim at three pixels. */
export function aimAt(
  center: Center,
  events: ReadonlyMap<string, number>,
  x: number,
  y: number,
  reach: number,
  under: string | null,
): string | null {
  let best = under;
  let nearest = under && events.get(under) ? reach / 2 : reach;
  for (const land of LANDS) {
    if (land.size > 3 || !events.get(land.code)) continue;
    const at = spotOn(center, land);
    const distance = at ? Math.hypot(at.x - x, at.y - y) : Infinity;
    if (distance < nearest) [nearest, best] = [distance, land.code];
  }
  return best;
}

/** The next country with events in the direction of an arrow key. */
export function landBeside(from: Land, key: string, lands: Land[]): Land {
  const [dx, dy] =
    { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[key] ?? [0, 0];
  let best = from;
  let score = Infinity;
  for (const land of lands) {
    const x = wrap(land.lon - from.lon) * Math.cos(((land.lat + from.lat) / 2) * RAD);
    const y = land.lat - from.lat;
    const ahead = x * dx! + y * dy!;
    const aside = Math.abs(x * dy! - y * dx!);
    if (land === from || ahead <= 0 || aside > ahead * 1.5) continue;
    if (ahead + aside * 2 < score) [score, best] = [ahead + aside * 2, land];
  }
  return best;
}
