import type { Metadata } from "next";
import { connection } from "next/server";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { CountryList } from "@/components/map/CountryList";
import { WorldMap } from "@/components/map/WorldMap";
import { Column } from "@/components/ui";
import { getCountries } from "@/lib/api";
import { TONES } from "@/lib/tones";

export const metadata: Metadata = {
  title: "World map",
  description: "Every country with its upcoming tech events. Pick one to see what is coming up.",
  alternates: { canonical: "/map" },
};

export default async function MapPage() {
  // Rendered on request: the API is not reachable while the site is being built.
  await connection();
  const countries = (await getCountries()).map(({ code, name, upcoming_events }) => ({
    code,
    name,
    events: upcoming_events,
  }));
  const active = countries.filter((c) => c.events > 0).length;
  return (
    <>
      <Header current="/map" />
      <main id="content" className="bg-sea">
        <Column className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 pt-[100px] pb-5 md:pt-28">
          <div>
            <h1 className="font-display text-[42px] leading-[44px] tracking-[-0.03em] md:text-page">
              Pick a country
            </h1>
            <p className="mt-2 text-base text-soft md:mt-1">
              {active} countries with events, the darker the busier
            </p>
          </div>
          <div className="flex items-center gap-6">
            <div aria-hidden className="flex gap-1">
              {TONES.map((color) => (
                <span key={color} className="size-4 rounded-full" style={{ background: color }} />
              ))}
            </div>
            <CountryList countries={countries} />
          </div>
        </Column>
        <WorldMap countries={countries} />
      </main>
      <div className="bg-white pt-5">
        <Footer />
      </div>
    </>
  );
}
