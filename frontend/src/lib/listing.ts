import "server-only";
import { getEvents } from "./api";
import { countriesAround, distance, findCity, readCity } from "./cities";
import { readDistance, toApiParams } from "./filters";
import type { EventDetails, EventPage } from "./types";

const MOST = 100;

/** Every event of a country that matches, page after page. */
async function everyEvent(params: URLSearchParams, country: string): Promise<EventDetails[]> {
  const read = (page: number) => {
    const query = new URLSearchParams(params);
    query.set("country", country);
    query.set("page", String(page));
    query.set("page_size", String(MOST));
    return getEvents(query);
  };
  const first = await read(1);
  const pages = Math.min(10, Math.ceil(first.total / MOST));
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => read(i + 2)));
  return [first, ...rest].flatMap((p) => p.items);
}

/** One page of events for the filters of an address, around a city when it names one. */
export async function listEvents(
  values: Record<string, string>,
  page: number,
  size: number,
): Promise<EventPage> {
  const params = toApiParams(values);
  if (!values.near) {
    params.set("page", String(page));
    params.set("page_size", String(size));
    return getEvents(params);
  }
  const city = readCity(values.near);
  if (!city) return { items: [], total: 0 };
  const km = readDistance(values.within);
  const found = await Promise.all(countriesAround(city, km).map((code) => everyEvent(params, code)));
  const items = found
    .flat()
    .filter((event) => {
      const place = event.format !== "online" && findCity(event.country?.code ?? null, event.city);
      return place && distance(city, place) <= km;
    })
    .sort((a, b) => (a.starts_at ?? "9").localeCompare(b.starts_at ?? "9"));
  return { items: items.slice((page - 1) * size, page * size), total: items.length };
}
