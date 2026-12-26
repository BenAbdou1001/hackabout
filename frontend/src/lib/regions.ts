import type { CountryWithCount } from "./types";

export const REGIONS = [
  { id: "europe", name: "Europe" },
  { id: "americas", name: "Americas" },
  { id: "asia", name: "Asia" },
  { id: "africa", name: "Africa" },
  { id: "mena", name: "Middle East & North Africa" },
  { id: "oceania", name: "Oceania" },
] as const;

export type RegionId = (typeof REGIONS)[number]["id"];

/** MENA is Middle East plus North Africa: a North African country is in both regions. */
export function countriesOf(region: RegionId, countries: CountryWithCount[]): CountryWithCount[] {
  return countries.filter((c) =>
    region === "mena"
      ? c.region === "middle_east" || c.subregion === "North Africa"
      : c.region === region,
  );
}

/** Cards of one page: two columns on "Explore", three on a country. */
export const PAGE_SIZES = [10, 12];

/** Name of the API region of a country, to put after "in". */
export const REGION_NAMES: Record<string, string> = {
  europe: "Europe",
  americas: "the Americas",
  asia: "Asia",
  africa: "Africa",
  middle_east: "the Middle East",
  oceania: "Oceania",
};
