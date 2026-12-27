import { connection } from "next/server";
import { Footer } from "@/components/Footer";
import { Globe } from "@/components/Globe";
import { Hackathons } from "@/components/Hackathons";
import { Header } from "@/components/Header";
import { SearchBox } from "@/components/map/SearchBox";
import { Posters } from "@/components/Posters";
import { Regions } from "@/components/Regions";
import { Weekend } from "@/components/Weekend";
import { getCountries, getEvents } from "@/lib/api";
import { SITE_NAME } from "@/lib/brand";
import { brandOf, byFame } from "@/lib/brands";
import { plural, toMapCountries, toView } from "@/lib/format";
import { pickHackathons, PLACES, toHackathon } from "@/lib/hackathons";
import { PAGE_SIZES } from "@/lib/regions";
import { loadChoices } from "@/lib/weekend";

export default async function HomePage() {
  // Rendered on request: the API is not reachable while the site is being built.
  await connection();
  const [countries, featured, all, hackathons, ...nearby] = await Promise.all([
    getCountries(),
    getEvents({ featured: "true", page_size: "10" }),
    // The same request as "Explore": both pages always show the same total.
    getEvents({ page: "1", page_size: String(PAGE_SIZES[0]) }),
    getEvents({ type: "hackathon", page_size: "100" }),
    ...PLACES.map((region) => getEvents({ type: "hackathon", region, page_size: "100" })),
  ]);
  const active = countries.filter((c) => c.upcoming_events > 0).length;
  const big = byFame(featured.items)
    .filter((e) => e.country && e.status !== "cancelled")
    .slice(0, 5)
    .toSorted((a, b) => (a.starts_at ?? "9").localeCompare(b.starts_at ?? "9"));
  const places = toMapCountries(countries);
  const choices = await loadChoices(big);
  return (
    <>
      <Header />
      <main id="content">
        <section
          data-frame
          className="on-blue bg-dots relative h-[814px] overflow-hidden text-center text-white lg:h-[max(820px,min(71.7vw,1032px))]"
        >
          <h1>
            <span className="mx-auto mt-[108px] block max-w-[230px] font-display text-[28px] leading-8 tracking-[-0.025em] md:max-w-none md:text-[38px] md:leading-[46px] lg:mt-[104px]">
              {plural(all.total, "tech event")} in {active} countries
            </span>
            <span
              aria-hidden
              className="mt-[18px] block font-display text-[min(20.5vw,276px)] leading-none font-medium tracking-[-0.035em] md:mt-6 md:text-[min(19.17vw,276px)]"
            >
              {SITE_NAME}
            </span>
          </h1>
          {/* The globe hides the feet of the name. */}
          <div className="relative -mt-[min(5.6vw,78px)]">
            <Globe
              countries={places}
              covered={[184, 150]}
              className="rise absolute top-0 left-1/2 w-[843px] -translate-x-1/2 shadow-globe lg:w-[min(94.5vw,1360px)]"
            />
            <div className="pointer-events-none relative z-20 px-5 pt-14 lg:pt-[72px]">
              <SearchBox
                countries={places}
                className="pointer-events-auto mx-auto max-w-[840px]"
              />
            </div>
          </div>
        </section>
        <Hackathons
          events={pickHackathons([...nearby, hackathons].flatMap((p) => p.items), 8).map((e) => toHackathon(e))}
          total={hackathons.total}
        />
        <Weekend choices={choices} today={new Date().getUTCDay() === 0 ? 1 : 0} />
        <Posters posters={big.map((e) => ({ event: toView(e), brand: brandOf(e) }))} />
        <Regions countries={countries} />
      </main>
      <Footer />
    </>
  );
}
