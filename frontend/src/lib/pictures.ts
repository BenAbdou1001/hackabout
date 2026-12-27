import "server-only";
import { AREA, areaView, CARD, CARD_VIEWS, cityView } from "./areas";
import { drawWindow, type View } from "./geo";

/** The land of the tall maps, as standalone SVG files: they stay out of the weight of the page. */
function draw(view: View, own: string | null): string {
  const { width, height } = AREA;
  const pieces = drawWindow(view, width, height, 0.5)
    .map((s) => `<path d="${s.d}"${own && s.code !== own ? ' fill="#dde6f7"' : ""}/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g fill="${own ? "#c3d1ee" : "#c9d5ec"}" stroke="#edf2fc" stroke-width="${own ? 3 : 2}" stroke-linejoin="round">${pieces}</g></svg>`;
}

/** "world", a region or a country. */
export function areaPicture(key: string): string | null {
  const view = areaView(key);
  return view && draw(view, /^[A-Z]{2}$/.test(key) ? key : null);
}

export function cityPicture(country: string, lon: number, lat: number, km: number): string | null {
  if (!/^[A-Z]{2}$/.test(country) || !(Math.abs(lat) <= 85 && Math.abs(lon) <= 180)) return null;
  return draw(cityView({ lon, lat }, km), country);
}

/** The countries of a region in white, to lay on a color. */
export function regionPicture(id: string, codes: ReadonlySet<string>): string | null {
  const view = CARD_VIEWS[id];
  if (!view) return null;
  const { width, height } = CARD;
  const d = drawWindow(view, width, height, 0.5)
    .filter((s) => codes.has(s.code))
    .map((s) => `<path d="${s.d}"/>`)
    .join("");
  // The gap between two countries is cut out, so that it works on any color.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><mask id="m"><g fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round">${d}</g></mask><rect width="100%" height="100%" fill="#fff" mask="url(#m)"/></svg>`;
}
