import data from "@/data/world.json";

export type MapCountry = { code: string; name: string; events: number };
export type Piece = MapCountry & {
  d: string;
  x: number;
  y: number;
  /** Width available for the label. */
  room: number;
  box: number[];
};
/** Finer outlines, worth their weight only once the map is zoomed. */
export type Detail = { land: string; countries: Record<string, string> };
export const DETAIL_FROM = 1.6;
/** Position of the map: a point p of the map is drawn at p * k + (x, y). */
export type View = { k: number; x: number; y: number };
export type Size = { width: number; height: number };

export const WORLD = { width: data.width, height: data.height, land: data.land };
export const HOME: View = { k: 1, x: 0, y: 0 };
const MAX_ZOOM = 10;

export function toPieces(countries: MapCountry[]): Piece[] {
  const known = new Map(countries.map((c) => [c.code, c]));
  return data.countries.map((c) => ({
    ...c,
    name: known.get(c.code)?.name ?? c.name,
    events: known.get(c.code)?.events ?? 0,
  }));
}

/** Pixels per map unit: the map covers its frame, as with `preserveAspectRatio="slice"`. */
export function scaleOf(size: Size): number {
  return Math.max(size.width / WORLD.width, size.height / WORLD.height);
}

/** Keeps the frame filled: no empty space beyond the edges of the map. */
export function clampView(view: View, size: Size): View {
  const k = Math.min(MAX_ZOOM, Math.max(1, view.k));
  const s = scaleOf(size);
  const limit = (value: number, length: number, visible: number) => {
    const start = (length - visible) / 2;
    return Math.min(start, Math.max(start + visible - length * k, value));
  };
  return {
    k,
    x: limit(view.x, WORLD.width, size.width / s),
    y: limit(view.y, WORLD.height, size.height / s),
  };
}

/** Zooms by `factor` around a point given in frame units (before the view is applied). */
export function zoomAt(view: View, factor: number, px: number, py: number, size: Size): View {
  const k = Math.min(MAX_ZOOM, Math.max(1, view.k * factor));
  const f = k / view.k;
  return clampView({ k, x: px - (px - view.x) * f, y: py - (py - view.y) * f }, size);
}

/** Frame pixels to frame units. */
export function toUnits(px: number, py: number, size: Size): [number, number] {
  const s = scaleOf(size);
  return [
    (px - size.width / 2) / s + WORLD.width / 2,
    (py - size.height / 2) / s + WORLD.height / 2,
  ];
}

/** Map point to frame pixels. */
export function toPixels(x: number, y: number, view: View, size: Size): [number, number] {
  const s = scaleOf(size);
  return [
    (x * view.k + view.x - WORLD.width / 2) * s + size.width / 2,
    (y * view.k + view.y - WORLD.height / 2) * s + size.height / 2,
  ];
}

const extent = (piece: Piece) =>
  Math.max(piece.box[2]! - piece.box[0]!, piece.box[3]! - piece.box[1]!);

/** Zones reachable in one click, as boxes on the map: far islands and Siberia are left out. */
export const ZONES: { name: string; box: [number, number, number, number] }[] = [
  { name: "Europe", box: [594, 36, 805, 176] },
  { name: "Africa", box: [583, 172, 873, 571] },
  { name: "Middle East", box: [757, 148, 914, 306] },
  { name: "Asia", box: [901, 96, 1205, 402] },
  { name: "North America", box: [189, 60, 473, 332] },
  { name: "South America", box: [319, 307, 508, 662] },
  { name: "Oceania", box: [1108, 393, 1344, 630] },
];

export function fitBox([x0, y0, x1, y1]: [number, number, number, number], size: Size): View {
  const s = scaleOf(size);
  const k = Math.min(size.width / s / (x1 - x0), size.height / s / (y1 - y0)) * 0.92;
  const zoom = Math.min(MAX_ZOOM, Math.max(1, k));
  return clampView(
    {
      k: zoom,
      x: WORLD.width / 2 - ((x0 + x1) / 2) * zoom,
      y: WORLD.height / 2 - ((y0 + y1) / 2) * zoom,
    },
    size,
  );
}

/** Between two views, `t` from 0 to 1: the zoom and the center move at an even pace. */
export function between(from: View, to: View, t: number): View {
  const k = from.k * (to.k / from.k) ** t;
  const center = (v: View, axis: "x" | "y", length: number) => (length / 2 - v[axis]) / v.k;
  const mix = (axis: "x" | "y", length: number) => {
    const a = center(from, axis, length);
    return length / 2 - (a + (center(to, axis, length) - a) * t) * k;
  };
  return { k, x: mix("x", WORLD.width), y: mix("y", WORLD.height) };
}

/**
 * The country meant by the pointer. Small ones attract it: nobody can aim at three pixels.
 * `under` is the country drawn there, `unit` the size of a pixel on the map.
 */
export function aim(
  pieces: Piece[],
  x: number,
  y: number,
  unit: number,
  under: string | null,
): string | null {
  let best: string | null = under;
  let nearest = (under ? 9 : 20) * unit;
  for (const piece of pieces) {
    if (extent(piece) > 16 * unit || (under && !piece.events)) continue;
    if (piece.code === under) return under;
    const distance = Math.hypot(piece.x - x, piece.y - y);
    if (distance < nearest) {
      nearest = distance;
      best = piece.code;
    }
  }
  return best;
}

/** How much a picked piece grows: small countries more, so that the lift is visible. */
export function growthOf(piece: Piece, pixelsPerUnit: number): number {
  return Math.min(2.2, Math.max(1.16, 34 / (extent(piece) * pixelsPerUnit)));
}

/** Nearest country in the direction of an arrow key. */
export function neighbor(from: Piece, key: string, pieces: Piece[]): Piece {
  const [dx, dy] =
    { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key] ?? [0, 0];
  let best = from;
  let score = Infinity;
  for (const piece of pieces) {
    const x = piece.x - from.x;
    const y = piece.y - from.y;
    const ahead = x * dx! + y * dy!;
    const aside = Math.abs(x * dy! - y * dx!);
    if (piece === from || ahead <= 0 || aside > ahead * 1.5) continue;
    const distance = ahead + aside * 2;
    if (distance < score) {
      score = distance;
      best = piece;
    }
  }
  return best;
}
