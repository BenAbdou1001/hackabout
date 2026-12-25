import "server-only";
import { readableCity } from "./cities";
import type { Option } from "./filters";
import type {
  ApiEvent,
  CountryWithCount,
  EventDetails,
  EventPage,
  Organizer,
  Tag,
} from "./types";

export const API_URL = process.env.API_INTERNAL_URL ?? "http://localhost:8010";
const FIVE_MINUTES = 300;

async function get<T>(
  path: string,
  params: Record<string, string> | URLSearchParams = {},
  revalidate = FIVE_MINUTES,
): Promise<T> {
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`${API_URL}${path}${query ? `?${query}` : ""}`, {
    next: { revalidate },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) return null as T;
  if (!response.ok) throw new Error(`API ${path}: HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

export const getCountries = () => get<CountryWithCount[]>("/countries");

/** Every country in alphabetical order, for the forms. */
export async function getCountryOptions(): Promise<Option[]> {
  const countries = await getCountries();
  return countries
    .map((c) => ({ value: c.code, label: c.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export const getTags = () => get<Tag[]>("/tags");

export const getOrganizer = (id: string) =>
  get<Organizer | null>(`/organizers/${encodeURIComponent(id)}`);

const withReadableCity = <T extends ApiEvent>(event: T): T => ({
  ...event,
  city: readableCity(event.country?.code ?? null, event.city),
});

export async function getEvents(
  params: Record<string, string> | URLSearchParams,
  revalidate?: number,
): Promise<EventPage> {
  const page = await get<EventPage>("/events", params, revalidate);
  return { ...page, items: page.items.map(withReadableCity) };
}

/** One minute only: a cancellation must show quickly. */
export async function getEvent(slug: string): Promise<EventDetails | null> {
  const event = await get<EventDetails | null>(`/events/${encodeURIComponent(slug)}`, {}, 60);
  return event && withReadableCity(event);
}

/** Not cached: every visitor types something else. */
export const searchEvents = (q: string) => getEvents({ q, page_size: "5" }, 0);

/** Google sign-in needs credentials in .env: the button only shows when they are there. */
export async function hasGoogle(): Promise<boolean> {
  try {
    const response = await fetch(`${API_URL}/auth/google`, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    return response.status === 302;
  } catch {
    return false;
  }
}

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
