import "server-only";
import type { City } from "./cities";
import { viewOf, type View } from "./geo";

/** The tall map next to the lists: what it shows, and at which scale. */

export const AREA = { width: 500, height: 860 };

const middle = (lon: number, lat: number, zoom: number): View => ({
  lon,
  lat,
  zoom,
  x: AREA.width / 2,
  y: AREA.height / 2,
});

const REGION_VIEWS: Record<string, View> = {
  // Europe, Africa and the Middle East: the part of the world that fits a tall frame.
  world: { lon: 10, lat: 39.7, zoom: 9.1, x: 144, y: 270 },
  europe: middle(12, 53, 15.5),
  americas: middle(-80, 8, 5.7),
  asia: middle(102, 24, 6.3),
  africa: middle(17, 2, 7.1),
  mena: middle(22, 28, 7.4),
  oceania: middle(148, -26, 7.8),
};

export function areaView(key: string): View | null {
  return REGION_VIEWS[key] ?? viewOf(key, AREA.width, AREA.height, 0.8);
}

/** Pixels of a radius on the map: a small circle for a small distance, never larger than the frame. */
const radiusOf = (km: number) => 34 * Math.sqrt(km / 50);

export function cityView(city: Pick<City, "lon" | "lat">, km: number): View & { radius: number } {
  const radius = radiusOf(km);
  return { ...middle(city.lon, city.lat, radius / (km / 111.2)), y: AREA.height * 0.42, radius };
}
