import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FilteredEvents, loadEvents, readFilters } from "@/components/FilteredEvents";
import { Footer } from "@/components/Footer";
import { HeroMap } from "@/components/map/HeroMap";
import { PageHero } from "@/components/PageHero";
import { Button, Column, SectionTitle } from "@/components/ui";
import { getCountries, getTags } from "@/lib/api";
import { filterGroups, type SearchParams } from "@/lib/filters";
import { plural } from "@/lib/format";
import { REGION_NAMES } from "@/lib/regions";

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

function titleSize(name: string): string {
  if (name.length <= 9) return "lg:text-[120px]";
  return name.length <= 16 ? "lg:text-[88px]" : "lg:text-[64px]";
}

export default async function CountryPage({ params, searchParams }: Props) {
  const { country, countries } = await find(params);
  const values = readFilters(await searchParams);
  delete values.country;
  delete values.region;
  const fixed = { country: country.code };
  const [page, tags] = await Promise.all([loadEvents(values, fixed), getTags()]);
  const others = countries
    .filter((c) => c.region === country.region && c !== country && c.upcoming_events > 0)
    .slice(0, 4);
  return (
    <>
      <PageHero
        back={{ href: "/#map", name: "World map" }}
        map={<HeroMap code={country.code} countries={countries} />}
      >
        <h1
          className={`font-display text-[52px] leading-none font-bold tracking-[-0.025em] text-balance md:text-[72px] ${titleSize(country.name)}`}
        >
          {country.name}
        </h1>
        <p className="mt-4 text-lg">
          {country.subregion}
          <br />
          {country.upcoming_events
            ? plural(country.upcoming_events, "upcoming event")
            : "No upcoming events yet"}
        </p>
        <Button href="/submit" className="mt-8">
          Submit an event
        </Button>
      </PageHero>
      <main id="content">
        <Column className="py-16 md:py-24">
          <SectionTitle>Upcoming events</SectionTitle>
          <FilteredEvents
            groups={filterGroups(tags)}
            values={values}
            fixed={fixed}
            page={page}
            placeholder={`Search in ${country.name}...`}
            lead="date"
          />
        </Column>
        {others.length > 0 && (
          <section className="bg-sea py-16 md:py-24">
            <Column>
              <SectionTitle>Elsewhere in {REGION_NAMES[country.region] ?? "the region"}</SectionTitle>
              <ul className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4 lg:gap-x-18">
                {others.map((c) => (
                  <li key={c.code}>
                    <Link href={`/country/${c.code.toLowerCase()}`} className="group block">
                      {/* eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize */}
                      <img
                        src={`/map/piece/${c.code}?tone`}
                        alt=""
                        width={184}
                        height={184}
                        loading="lazy"
                        className="size-28 transition-transform duration-200 ease-out group-hover:-translate-y-1 md:size-46"
                      />
                      <h3 className="mt-6 font-display text-2xl leading-[1.2] font-bold tracking-[-0.01em] underline-offset-4 group-hover:underline">
                        {c.name}
                      </h3>
                      <p className="text-soft">{plural(c.upcoming_events, "event")}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </Column>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
