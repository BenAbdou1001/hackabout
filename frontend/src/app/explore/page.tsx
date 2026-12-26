import type { Metadata } from "next";
import { FilterBar } from "@/components/FilterBar";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { AreaMap, CityMap } from "@/components/map/AreaMap";
import { Results } from "@/components/Results";
import { ScopeSwitch } from "@/components/ScopeSwitch";
import { SearchField } from "@/components/SearchField";
import { Band, Button, Column } from "@/components/ui";
import { getCountries, getTags } from "@/lib/api";
import { readCity } from "@/lib/cities";
import { DISTANCES, filterGroups, readDistance, readFilters, type SearchParams } from "@/lib/filters";
import { plural } from "@/lib/format";
import { listEvents } from "@/lib/listing";
import { PAGE_SIZES, REGIONS } from "@/lib/regions";

export const metadata: Metadata = {
  title: "Explore tech events",
  description:
    "Every upcoming hackathon, conference, meetup, workshop and CTF we know of, by country, date, price and topic.",
  alternates: { canonical: "/explore" },
};

const SIZE = PAGE_SIZES[0]!;

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const values = readFilters(params);
  const [page, tags, countries] = await Promise.all([
    listEvents(values, 1, SIZE),
    getTags(),
    getCountries(),
  ]);
  const near = values.near !== undefined;
  const city = readCity(values.near);
  const km = readDistance(values.within);
  const cityCountry = countries.find((c) => c.code === city?.country);
  const country = countries.find((c) => c.code === values.country?.toUpperCase());
  const region = REGIONS.find((r) => r.id === values.region);
  const place = country?.name ?? region?.name;
  const onMap = params.view === "map";
  const switched = new URLSearchParams(values);
  if (!onMap) switched.set("view", "map");
  const wider = DISTANCES.find((d) => d > km);
  const widerQuery = new URLSearchParams({ ...values, within: String(wider) });
  const map = "h-[70svh] lg:sticky lg:top-28 lg:h-[min(860px,calc(100svh-136px))]";

  const intro = !near
    ? `${plural(page.total, "event")}${place ? ` in ${place}` : ""}, the next ones first`
    : city
      ? `In and around ${city.name}, the next ones first`
      : "Choose a city to see what happens around it";

  return (
    <>
      <Header current="/explore" />
      <main id="content">
        <Band className="flex flex-col gap-4 pt-[100px] pb-6 md:gap-6 md:pt-[136px] md:pb-10">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-6">
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-[42px] leading-[44px] tracking-[-0.03em] md:text-page">
                {near ? "Events near you" : "Explore events"}
              </h1>
              <p className="mt-4 text-base md:mt-5" role="status">
                {intro}
              </p>
            </div>
            <div className="on-white flex flex-col gap-4 md:flex-row md:items-center lg:gap-6">
              <ScopeSwitch near={near} />
              <SearchField
                values={values}
                placeholder="Search events"
                className="md:flex-1 lg:w-[380px] lg:flex-none xl:w-[480px]"
              />
            </div>
          </div>
          <FilterBar
            groups={near ? filterGroups(tags, countries).slice(2) : filterGroups(tags, countries)}
            values={near ? { ...values, within: String(km) } : values}
            city={near ? (city ? `${city.name}, ${cityCountry?.name ?? city.country}` : "") : undefined}
          >
            <Button href={`/explore?${switched}`} look="secondary" className="max-md:flex-1 lg:hidden">
              {onMap ? "List" : "Map"}
            </Button>
          </FilterBar>
        </Band>
        <Column className="grid gap-6 pt-5 pb-14 md:pt-10 md:pb-24 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_500px]">
          <div className={onMap ? "max-lg:hidden" : ""}>
            {near && !city ? (
              <div className="min-h-60 rounded-card bg-pale p-6 md:p-8">
                <p className="font-display text-sub">Where are you?</p>
                <p className="mt-2 text-base text-soft">
                  We could not find your position. Choose a city in the filters.
                </p>
              </div>
            ) : (
            <Results page={page} values={values} size={SIZE} columns={2}>
              {near && city && wider && (
                <Button href={`/explore?${widerQuery}`} look="secondary" className="max-md:w-full">
                  Search a wider area
                </Button>
              )}
            </Results>
            )}
          </div>
          <div className={onMap ? "" : "max-lg:hidden"}>
            {city ? (
              <CityMap city={city} km={km} className={map} />
            ) : (
              <AreaMap
                countries={countries}
                place={country?.code ?? region?.id ?? "world"}
                values={near ? {} : values}
                className={map}
              />
            )}
          </div>
        </Column>
      </main>
      <Footer />
    </>
  );
}
