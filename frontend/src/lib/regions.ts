import type { CountryWithCount } from "./types";

export const REGIONS = [
  { id: "europe", name: "Europe" },
  { id: "americas", name: "Americas" },
  { id: "asia", name: "Asia" },
  { id: "africa", name: "Africa" },
  { id: "mena", name: "Middle East and North Africa" },
  { id: "oceania", name: "Oceania" },
] as const;

export type RegionId = (typeof REGIONS)[number]["id"];

/** MENA is Middle East plus North Africa: a North African country is in both regions. */
export function countEvents(region: RegionId, countries: CountryWithCount[]): number {
  return countries
    .filter((c) =>
      region === "mena"
        ? c.region === "middle_east" || c.subregion === "North Africa"
        : c.region === region,
    )
    .reduce((sum, c) => sum + c.upcoming_events, 0);
}

export const PAGE_SIZE = 20;

/** Name of the API region of a country, to put after "in". */
export const REGION_NAMES: Record<string, string> = {
  europe: "Europe",
  americas: "the Americas",
  asia: "Asia",
  africa: "Africa",
  middle_east: "the Middle East",
  oceania: "Oceania",
};
