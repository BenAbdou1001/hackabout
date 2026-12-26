import "server-only";
import { AREA, areaView, cityView } from "./areas";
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
