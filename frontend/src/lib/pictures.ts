import "server-only";
import regions from "@/data/regions.json";
import world from "@/data/world.json";
import { drawWindow, silhouette, viewOf, worldSilhouette } from "./geo";
import type { RegionId } from "./regions";
import { tone } from "./tones";

/** The decorative maps, as standalone SVG files: they stay out of the weight of the page. */

const SEA = "#dde2e0";
const SEAM = "#a9b1ae";
const PICKED = "#d92b1a";
const SHADOW = "#0a1410";

type Counts = Map<string, number>;

export const isRegion = (id: string): id is RegionId => Object.hasOwn(regions, id);

export function regionPicture(id: RegionId, counts: Counts): string {
  const { land, countries } = regions[id];
  const pieces = countries
    .map((c) => `<path d="${c.d}" fill="${tone(counts.get(c.code) ?? 0)}"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 404 256"><path d="${land}" transform="translate(0 2)" fill="${SHADOW}" fill-opacity=".18"/><path d="${land}" fill="${SEAM}"/>${pieces}</svg>`;
}

export const WINDOWS = {
  large: { width: 888, height: 512 },
  small: { width: 440, height: 196 },
};

/** A window on the real map, with one country lifted among its neighbors. */
export function windowPicture(
  code: string,
  size: keyof typeof WINDOWS,
  counts: Counts,
  night: boolean,
): string | null {
  const { width, height } = WINDOWS[size];
  const view = viewOf(code, width, height);
  if (!view) return null;
  const shapes = drawWindow({ ...view, y: view.y + height * 0.02 }, width, height);
  const picked = shapes.find((s) => s.code === code);
  const seam = night ? "#0a0a0a" : SEAM;
  const pieces = shapes
    .map((s) => {
      const color = night ? "#3a3f3d" : tone(counts.get(s.code) ?? 0);
      return `<path d="${s.d}" fill="${s === picked ? seam : color}"/>`;
    })
    .join("");
  const shadow = night
    ? ""
    : `<path d="${shapes.map((s) => s.d).join("")}" transform="translate(0 3)" fill="${SHADOW}" fill-opacity=".16"/>`;
  const rise = height * 0.024;
  const lifted = picked
    ? `<path d="${picked.d}" fill="${PICKED}" style="transform-box:fill-box;transform-origin:center;transform:translateY(${-rise}px) scale(1.05);filter:drop-shadow(0 ${rise * 1.3}px ${rise}px rgb(10 20 16/.4))"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${night ? "#141615" : SEA}"/>${shadow}<g stroke="${seam}" stroke-width="1.5" stroke-linejoin="round">${pieces}</g>${lifted}</svg>`;
}

const PIECE = 104;

/** The piece of a country, black in lists and with its tone among other countries. */
export function piecePicture(code: string, counts?: Counts): string | null {
  if (code !== "WORLD" && !/^[A-Z]{2}$/.test(code)) return null;
  // Some territories have no shape of their own on the map, such as Réunion.
  const d = (code !== "WORLD" && silhouette(code, PIECE)) || worldSilhouette(PIECE);
  const shadow = counts
    ? `<path d="${d}" transform="translate(0 1.5)" fill="${SHADOW}" fill-opacity=".18" stroke="${SHADOW}" stroke-opacity=".18"/>`
    : "";
  const look = counts
    ? `fill="${tone(counts.get(code) ?? 0)}" stroke="${SEAM}" stroke-width=".8" stroke-linejoin="round"`
    : 'fill="#0a0a0a"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${counts ? "-2 -2 108 108" : `0 0 ${PIECE} ${PIECE}`}">${shadow}<path d="${d}" ${look}/></svg>`;
}

/** The whole flat map, for online events. */
export function worldPicture(counts: Counts): string {
  const pieces = world.countries
    .map((c) => `<path d="${c.d}" fill="${tone(counts.get(c.code) ?? 0)}"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${world.width} ${world.height}"><path d="${world.land}" transform="translate(0 2)" fill="${SHADOW}" fill-opacity=".18"/><path d="${world.land}" fill="${SEAM}"/>${pieces}</svg>`;
}

/** South America with one piece missing, lying next to the map. */
export function footerPicture(): string {
  const shapes = drawWindow({ lon: -66, lat: -13, zoom: 13.5, x: 622, y: 260 }, 1040, 520);
  const missing = shapes.find((s) => s.code === "PE");
  const pieces = shapes
    .map((s) => `<path d="${s.d}" fill="${s === missing ? "#141615" : "#3a3f3d"}"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 520"><g stroke="#060706" stroke-width="2" stroke-linejoin="round">${pieces}</g><path d="${missing?.d ?? ""}" fill="${PICKED}" style="transform-box:fill-box;transform-origin:center;transform:translate(-215px,-4px) rotate(-14deg) scale(1.06);filter:drop-shadow(0 16px 12px rgb(0 0 0/.4))"/></svg>`;
}
