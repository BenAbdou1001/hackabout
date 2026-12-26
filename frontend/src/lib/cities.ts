import "server-only";
import data from "@/data/cities.json";

type Country = { names: Record<string, number>; places: [string, number, number][] };
export type Place = { name: string; lon: number; lat: number };

const NO_ACCENT_FORM: Record<string, string> = { ł: "l", đ: "d", ø: "o", ı: "i" };

/** Same rule as `simplify` in scripts/build_cities.py. */
export function simplifyName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[łđøı]/g, (c) => NO_ACCENT_FORM[c] ?? c)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function findCity(countryCode: string | null, city: string | null): Place | null {
  const country = (data as unknown as Record<string, Country>)[countryCode ?? ""];
  if (!country || !city) return null;
  // "Paris, Île-de-France" or "Lyon (Villeurbanne)": the whole name first, then its parts.
  for (const name of [city, ...city.split(/[,(/]| - /)]) {
    const key = simplifyName(name);
    const place = Object.hasOwn(country.names, key) && country.places[country.names[key]!];
    if (place) return { name: place[0], lon: place[1], lat: place[2] };
  }
  return null;
}

/** Cities written in another alphabet get their usual Latin name. */
export function readableCity(countryCode: string | null, city: string | null): string | null {
  if (!city || /\p{Script=Latin}/u.test(city)) return city;
  const name = findCity(countryCode, city)?.name;
  // Transliterations are full of marks nobody types: "Ītaharī".
  return name?.normalize("NFD").replace(/\p{M}/gu, "") ?? city;
}

const DATA = data as unknown as Record<string, Country>;

/** Kilometers between two points of the Earth. */
export function distance(a: { lon: number; lat: number }, b: { lon: number; lat: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}

export type City = Place & { country: string };

/** "FR-Paris", as in the address of "Near me". */
export const cityKey = (city: { country: string; name: string }) => `${city.country}-${city.name}`;

export function readCity(key: string | undefined): City | null {
  const [, country, name] = /^([A-Z]{2})-(.{1,100})$/.exec(key ?? "") ?? [];
  const place = findCity(country ?? null, name ?? null);
  return place && country ? { ...place, country } : null;
}

/** The large city around a point rather than its suburb; the nearest place far from any city. */
export function cityAround(point: { lon: number; lat: number }): City {
  let best: { rank: number; city: City } | null = null;
  for (const [country, { places }] of Object.entries(DATA)) {
    places.forEach(([name, lon, lat], index) => {
      if (Math.abs(lat - point.lat) > 3 && best) return;
      const km = distance(point, { lon, lat });
      // Places are sorted by population.
      const rank = km <= 25 ? index : 1e6 + km;
      if (!best || rank < best.rank) best = { rank, city: { name, lon, lat, country } };
    });
  }
  return best!.city;
}

/** Countries with a city less than `km` away. */
export function countriesAround(point: { lon: number; lat: number }, km: number): string[] {
  const degrees = km / 111 + 0.1;
  return Object.keys(DATA).filter((country) =>
    DATA[country]!.places.some(
      ([, lon, lat]) => Math.abs(lat - point.lat) <= degrees && distance(point, { lon, lat }) <= km,
    ),
  );
}

/** Cities whose name starts with these letters, the largest first. */
export function searchCities(text: string, count = 8): City[] {
  const wanted = simplifyName(text);
  if (wanted.length < 2) return [];
  const found: { rank: number; city: City }[] = [];
  for (const [country, { names, places }] of Object.entries(DATA)) {
    const best = new Map<number, boolean>();
    for (const name of Object.keys(names)) {
      if (name.startsWith(wanted)) best.set(names[name]!, best.get(names[name]!) || name === wanted);
    }
    for (const [index, exact] of best) {
      const [name, lon, lat] = places[index]!;
      found.push({ rank: index - (exact ? 1e5 : 0), city: { name, lon, lat, country } });
    }
  }
  return found
    .sort((a, b) => a.rank - b.rank)
    .slice(0, count)
    .map((f) => f.city);
}
