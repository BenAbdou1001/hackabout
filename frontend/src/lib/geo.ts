import "server-only";
import data from "@/data/geo.json";

/** Zoomed maps and country silhouettes, drawn on the server from Natural Earth outlines. */

type Point = [number, number];
type Box = [x0: number, y0: number, x1: number, y1: number];
type Shape = { code: string; d: string; area: number };

const RINGS: { code: string; flat: number[]; box: Box }[] = [];
for (const [code, rings] of Object.entries(data as unknown as Record<string, number[][]>)) {
  for (const flat of rings) {
    const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < flat.length; i += 2) {
      const lon = flat[i]!;
      const lat = flat[i + 1]!;
      box[0] = Math.min(box[0], lon);
      box[1] = Math.min(box[1], lat);
      box[2] = Math.max(box[2], lon);
      box[3] = Math.max(box[3], lat);
    }
    RINGS.push({ code, flat, box });
  }
}

const rad = (degrees: number) => (degrees * Math.PI) / 180;

function area(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i]!;
    const [x2, y2] = points[(i + 1) % points.length]!;
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum / 2);
}

/** Douglas-Peucker: drops the points that do not change the outline by more than `tolerance`. */
export function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 4) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: Point[] = [[0, points.length - 1]];
  for (let range = stack.pop(); range; range = stack.pop()) {
    const [first, last] = range;
    const [ax, ay] = points[first]!;
    const [bx, by] = points[last]!;
    const length = Math.hypot(bx - ax, by - ay);
    let farthest = tolerance;
    let index = 0;
    for (let i = first + 1; i < last; i++) {
      const [x, y] = points[i]!;
      const distance =
        length > 1e-9
          ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length
          : Math.hypot(x - ax, y - ay);
      if (distance > farthest) {
        farthest = distance;
        index = i;
      }
    }
    if (index) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Sutherland-Hodgman, on a rectangle. */
export function clip(points: Point[], [x0, y0, x1, y1]: Box): Point[] {
  const sides: [axis: 0 | 1, limit: number, sign: 1 | -1][] = [
    [0, x0, 1],
    [0, x1, -1],
    [1, y0, 1],
    [1, y1, -1],
  ];
  let out = points;
  for (const [axis, limit, sign] of sides) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const a = input[(i + input.length - 1) % input.length]!;
      const b = input[i]!;
      const aIn = (a[axis] - limit) * sign >= 0;
      const bIn = (b[axis] - limit) * sign >= 0;
      if (aIn !== bIn) {
        const t = (limit - a[axis]) / (b[axis] - a[axis]);
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
      if (bIn) out.push(b);
    }
  }
  return out;
}

function toPath(points: Point[]): string {
  return `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
}

type View = { lon: number; lat: number; zoom: number; x: number; y: number };

function project(flat: number[], view: View): Point[] {
  const kx = Math.cos(rad(view.lat)) * view.zoom;
  const points: Point[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    points.push([
      view.x + (flat[i]! - view.lon) * kx,
      view.y - (flat[i + 1]! - view.lat) * view.zoom,
    ]);
  }
  return points;
}

/** The main land of a country and what lies near it: not Alaska, nor overseas territories. */
function heart(code: string) {
  const found = RINGS.filter((r) => r.code === code).map((ring) => {
    const [x0, y0, x1, y1] = ring.box;
    const kx = Math.cos(rad((y0 + y1) / 2));
    return { ring, cx: ((x0 + x1) / 2) * kx, cy: (y0 + y1) / 2, size: area(project(ring.flat, { lon: 0, lat: (y0 + y1) / 2, zoom: 1, x: 0, y: 0 })), span: Math.max((x1 - x0) * kx, y1 - y0) };
  });
  const main = found.sort((a, b) => b.size - a.size)[0];
  if (!main) return null;
  const rings = found
    .filter(
      (r) =>
        r.size >= main.size * 0.03 &&
        Math.hypot(r.cx - main.cx, r.cy - main.cy) <= main.span * 0.9,
    )
    .map((r) => r.ring);
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { box: r } of rings) {
    box[0] = Math.min(box[0], r[0]);
    box[1] = Math.min(box[1], r[1]);
    box[2] = Math.max(box[2], r[2]);
    box[3] = Math.max(box[3], r[3]);
  }
  return { rings, box };
}

/** View that shows a country at the center, filling `share` of the frame. */
export function viewOf(code: string, width: number, height: number, share = 0.62): View | null {
  const found = heart(code);
  if (!found) return null;
  const [x0, y0, x1, y1] = found.box;
  const lat = (y0 + y1) / 2;
  const zoom = Math.min(
    (width * share) / ((x1 - x0) * Math.cos(rad(lat))),
    (height * share) / (y1 - y0),
    900,
  );
  return { lon: (x0 + x1) / 2, lat, zoom, x: width / 2, y: height / 2 };
}

/** Every country visible in the frame, largest first. */
export function drawWindow(view: View, width: number, height: number): Shape[] {
  const margin = 40;
  const kx = Math.cos(rad(view.lat)) * view.zoom;
  const west = view.lon - (view.x + margin) / kx;
  const east = view.lon + (width - view.x + margin) / kx;
  const north = view.lat + (view.y + margin) / view.zoom;
  const south = view.lat - (height - view.y + margin) / view.zoom;
  const shapes = new Map<string, Shape>();
  for (const { code, flat, box } of RINGS) {
    if (box[2] < west || box[0] > east || box[3] < south || box[1] > north) continue;
    const points = simplify(
      clip(project(flat, view), [-margin, -margin, width + margin, height + margin]),
      0.3,
    );
    const size = area(points);
    if (points.length < 3 || size < 4) continue;
    const shape = shapes.get(code) ?? { code, d: "", area: 0 };
    shape.d += toPath(points);
    shape.area += size;
    shapes.set(code, shape);
  }
  return [...shapes.values()].sort((a, b) => b.area - a.area);
}

const silhouettes = new Map<string, string | null>();

/** Outline of a country, centered in a square. */
export function silhouette(code: string, size: number): string | null {
  const key = `${code}:${size}`;
  const known = silhouettes.get(key);
  if (known !== undefined) return known;
  const found = heart(code);
  const view = viewOf(code, size, size, 1);
  const d =
    found && view
      ? found.rings.map((r) => toPath(simplify(project(r.flat, view), 0.25))).join("")
      : null;
  silhouettes.set(key, d);
  return d;
}

/** The whole world, for online events. */
export function worldSilhouette(size: number): string {
  const key = `world:${size}`;
  const known = silhouettes.get(key);
  if (known) return known;
  const view: View = { lon: 0, lat: 20, zoom: size / (360 * Math.cos(rad(20))), x: size / 2, y: size / 2 };
  const d = RINGS.map(({ flat }) => project(flat, view))
    .filter((points) => area(points) > 0.6)
    .map((points) => toPath(simplify(points, 0.3)))
    .join("");
  silhouettes.set(key, d);
  return d;
}
