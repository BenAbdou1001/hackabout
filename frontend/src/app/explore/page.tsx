import type { Metadata } from "next";
import { FilteredEvents, loadEvents, readFilters } from "@/components/FilteredEvents";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Column, PageTitle } from "@/components/ui";
import { getCountries, getTags } from "@/lib/api";
import { filterGroups, type SearchParams } from "@/lib/filters";
import { plural } from "@/lib/format";
import { REGIONS } from "@/lib/regions";

export const metadata: Metadata = {
  title: "Explore tech events",
  description:
    "Every upcoming hackathon, conference, meetup, workshop and CTF we know of, by country, date, price and topic.",
  alternates: { canonical: "/explore" },
};

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const values = readFilters(await searchParams);
  const [page, tags, countries] = await Promise.all([loadEvents(values), getTags(), getCountries()]);
  const country = countries.find((c) => c.code === values.country?.toUpperCase());
  const region = REGIONS.find((r) => r.id === values.region);
  const place = country ? ` in ${country.name}` : region ? ` in ${region.name}` : "";
  return (
    <>
      <Header current="/explore" />
      <main id="content">
        <Column className="pt-10 pb-16 md:pt-16 md:pb-28">
          <PageTitle>Explore events{place}</PageTitle>
          <p className="mt-4 mb-8 text-lg text-soft md:mb-12" role="status">
            {plural(page.total, "event")}, the next ones first
          </p>
          <FilteredEvents
            groups={filterGroups(tags, countries)}
            values={values}
            page={page}
            placeholder="Search events..."
          />
        </Column>
      </main>
      <Footer />
    </>
  );
}
