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
