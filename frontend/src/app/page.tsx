import { connection } from "next/server";
import { Featured } from "@/components/Featured";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Hero } from "@/components/map/Hero";
import { Regions } from "@/components/Regions";
import { Upcoming } from "@/components/Upcoming";
import { getCountries, getEvents, getStartingEvents } from "@/lib/api";
import { brandOf, byFame } from "@/lib/brands";
import { toView } from "@/lib/format";

export default async function HomePage() {
  // Rendered on request: the API is not reachable while the site is being built.
  await connection();
  const [countries, featured, upcoming, all] = await Promise.all([
    getCountries(),
    getEvents({ featured: "true", page_size: "10" }),
    getStartingEvents(6),
    getEvents({ page_size: "1" }),
  ]);
  const picked = byFame(featured.items)
    .filter((e) => e.country && e.status !== "cancelled")
    .slice(0, 5)
    .map((e) => ({ event: toView(e), brand: brandOf(e) }));
  return (
    <>
      <Header onSea />
      <main id="content">
        <Hero
          countries={countries.map(({ code, name, upcoming_events }) => ({
            code,
            name,
            events: upcoming_events,
          }))}
          total={all.total}
        />
        <Featured events={picked} />
        {/* Without a featured event, the white section goes first: two grey ones never touch. */}
        {picked.length > 0 ? (
          <>
            <div className="h-16 md:h-28" />
            <Regions countries={countries} />
            <Upcoming events={upcoming.map((e) => toView(e))} total={all.total} />
          </>
        ) : (
          <>
            <Upcoming events={upcoming.map((e) => toView(e))} total={all.total} />
            <Regions countries={countries} />
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
