import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FilterBar } from "@/components/FilterBar";
import { Flag } from "@/components/Flag";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { CountryMap } from "@/components/map/CountryMap";
import { Results } from "@/components/Results";
import { SearchField } from "@/components/SearchField";
import { Column, pageTitleSize, PartTitle } from "@/components/ui";
import { getCountries, getTags } from "@/lib/api";
import { filterGroups, readFilters, type SearchParams } from "@/lib/filters";
import { plural } from "@/lib/format";
import { listEvents } from "@/lib/listing";
import { PAGE_SIZES, REGION_NAMES } from "@/lib/regions";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<SearchParams> };

async function find(params: Props["params"]) {
  const code = (await params).code.toUpperCase();
  const countries = await getCountries();
  const country = countries.find((c) => c.code === code);
  if (!country) notFound();
  return { country, countries };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country } = await find(params);
  return {
    title: `Tech events in ${country.name}`,
    description: `${plural(country.upcoming_events, "upcoming event")} in ${country.name}: hackathons, conferences, meetups and CTFs, with dates, prices and who can attend.`,
    alternates: { canonical: `/country/${country.code.toLowerCase()}` },
  };
}

const SIZE = PAGE_SIZES[1]!;

export default async function CountryPage({ params, searchParams }: Props) {
  const { country, countries } = await find(params);
  const values = readFilters(await searchParams);
  delete values.country;
  delete values.region;
  delete values.near;
  delete values.within;
  const fixed = { country: country.code };
  const [page, tags] = await Promise.all([listEvents({ ...values, ...fixed }, 1, SIZE), getTags()]);
  const others = countries
    .filter((c) => c.region === country.region && c !== country && c.upcoming_events > 0)
    .slice(0, 4);
  return (
    <>
      <Header />
      <main id="content">
        <div className="relative flex flex-col bg-pale lg:h-[560px]">
          <CountryMap
            code={country.code}
            countries={countries}
            look="pale"
            height={560}
            at={{ x: 1108, y: 272 }}
            room={{ width: 660, height: 512 }}
          />
          <Column className="pointer-events-none relative pb-10 *:pointer-events-auto max-lg:order-first max-lg:pt-28 lg:pt-[163px]">
            <Flag code={country.code} className="w-16 md:w-22" />
            <h1 className={`mt-4 max-w-[640px] font-display text-balance md:mt-5 ${pageTitleSize(country.name)}`}>
              {country.name}
            </h1>
            <p className="mt-3 text-base text-soft md:mt-5 md:text-[19px] md:leading-7">
              {country.upcoming_events
                ? plural(country.upcoming_events, "upcoming event")
                : "No upcoming events yet"}{" "}
              in {country.subregion}
            </p>
            <SearchField
              values={values}
              placeholder={`Search in ${country.name}`}
              className="mt-5 max-w-[480px]"
            />
          </Column>
        </div>
        <Column className="pt-12 md:pt-16">
          <PartTitle>Upcoming events</PartTitle>
          <div className="mb-5 md:mb-7">
            <FilterBar groups={filterGroups(tags)} values={values} outlined />
          </div>
          <Results page={page} values={values} fixed={fixed} size={SIZE} local />
        </Column>
        <Column className="pt-16 pb-14 md:pt-22 md:pb-24">
          {others.length > 0 && (
            <>
              <PartTitle link={{ href: "/map", name: "See all countries" }}>
                Elsewhere in {REGION_NAMES[country.region] ?? "the region"}
              </PartTitle>
              <ul className="grid gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-4">
                {others.map((c) => (
                  <li key={c.code}>
                    <Link
                      href={`/country/${c.code.toLowerCase()}`}
                      className="flex items-center gap-4 rounded-card bg-pale p-5 transition-colors duration-150 hover:bg-window"
                    >
                      <Flag code={c.code} className="w-[52px]" />
                      <span className="min-w-0">
                        <span className="block truncate text-[17px] leading-6 font-semibold tracking-[-0.01em]">
                          {c.name}
                        </span>
                        <span className="mt-0.5 block text-sm text-soft">
                          {plural(c.upcoming_events, "event")}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Column>
      </main>
      <Footer />
    </>
  );
}
