import "server-only";
import type { ApiEvent, CountryWithCount, EventPage } from "./types";

const API_URL = process.env.API_INTERNAL_URL ?? "http://localhost:8010";
const FIVE_MINUTES = 300;

async function get<T>(
  path: string,
  params: Record<string, string> = {},
  revalidate = FIVE_MINUTES,
): Promise<T> {
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`${API_URL}${path}${query ? `?${query}` : ""}`, {
    next: { revalidate },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`API ${path}: HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

export const getCountries = () => get<CountryWithCount[]>("/countries");

export const getEvents = (params: Record<string, string>) => get<EventPage>("/events", params);

/** Not cached: every visitor types something else. */
export const searchEvents = (q: string) => get<EventPage>("/events", { q, page_size: "5" }, 0);

/** Next events to start. The ones already under way only show up when there is nothing else. */
export async function getStartingEvents(
  count: number,
  params: Record<string, string> = {},
): Promise<ApiEvent[]> {
  const { items } = await getEvents({ ...params, page_size: "100" });
  const midnight = new Date().setUTCHours(0, 0, 0, 0);
  const next = items.filter((e) => e.starts_at && new Date(e.starts_at).getTime() >= midnight);
  return (next.length ? next : items).slice(0, count);
}
