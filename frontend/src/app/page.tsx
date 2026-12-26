import { connection } from "next/server";
import { Footer } from "@/components/Footer";
import { Globe } from "@/components/Globe";
import { Header } from "@/components/Header";
import { SearchBox } from "@/components/map/SearchBox";
import { Posters } from "@/components/Posters";
import { Regions } from "@/components/Regions";
import { Weekend } from "@/components/Weekend";
import { getCountries, getEvents } from "@/lib/api";
import { SITE_NAME } from "@/lib/brand";
import { brandOf, byFame } from "@/lib/brands";
import { plural, toView } from "@/lib/format";
import { loadChoices } from "@/lib/weekend";

const SPOTS = [
  { code: "DE", side: "right", on: "wide" },
  { code: "ES", side: "left", on: "wide" },
  { code: "IN", side: "right", on: "wide" },
  { code: "DZ", side: "left", on: "wide" },
  { code: "PK", side: "right", on: "wide" },
  { code: "DZ", side: "right", on: "phone" },
  { code: "NG", side: "right", on: "phone" },
] as const;

export default async function HomePage() {
  // Rendered on request: the API is not reachable while the site is being built.
  await connection();
  const [countries, featured, all] = await Promise.all([
    getCountries(),
    getEvents({ featured: "true", page_size: "10" }),
    getEvents({ page_size: "1" }),
  ]);
  const active = countries.filter((c) => c.upcoming_events > 0).length;
  const big = byFame(featured.items)
    .filter((e) => e.country && e.status !== "cancelled")
    .slice(0, 5)
    .toSorted((a, b) => (a.starts_at ?? "9").localeCompare(b.starts_at ?? "9"));
  const choices = await loadChoices(big);
  return (
    <>
      <Header />
      <main id="content">
        <section className="on-blue bg-dots relative h-[814px] overflow-hidden text-center text-white lg:h-[max(820px,min(71.7vw,1032px))]">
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
              countries={countries}
              spots={[...SPOTS]}
              className="rise shadow-globe absolute top-0 left-1/2 w-[843px] -translate-x-[calc(50%-76px)] lg:w-[min(94.5vw,1360px)] lg:-translate-x-1/2"
            />
            <div className="relative z-20 px-5 pt-14 lg:pt-[72px]">
              <SearchBox
                countries={countries.map(({ code, name, upcoming_events }) => ({
                  code,
                  name,
                  events: upcoming_events,
                }))}
                className="mx-auto max-w-[840px]"
              />
            </div>
          </div>
        </section>
        <Weekend choices={choices} today={new Date().getUTCDay() === 0 ? 1 : 0} />
        <Posters posters={big.map((e) => ({ event: toView(e), brand: brandOf(e) }))} />
        <Regions countries={countries} />
      </main>
      <Footer />
    </>
  );
}
