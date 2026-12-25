"use client";

import { useMemo } from "react";
import { plural } from "@/lib/format";
import { TONES } from "@/lib/tones";
import { Column } from "../ui";
import { CountryList } from "./CountryList";
import { PuzzleMap } from "./PuzzleMap";
import { SearchBox } from "./SearchBox";
import { toPieces, type MapCountry } from "./world";

export function Hero({ countries, total }: { countries: MapCountry[]; total: number }) {
  const pieces = useMemo(() => toPieces(countries), [countries]);
  const active = countries.filter((c) => c.events > 0).length;
  return (
    <section className="bg-sea">
      <Column className="relative z-20 flex flex-col gap-6 pt-4 pb-5 lg:flex-row lg:items-end lg:justify-between lg:pb-6">
        <h1 className="shrink-0 font-display text-[40px] leading-[0.98] font-bold tracking-[-0.025em] md:text-[52px] xl:text-[60px]">
          Discover tech events <br className="hidden sm:block" />
          happening around the world.
        </h1>
        <SearchBox countries={countries} className="lg:mb-1 lg:w-[270px] xl:w-[340px] min-[1400px]:w-[440px]" />
      </Column>
      <div id="map" className="relative scroll-mt-4">
        <PuzzleMap pieces={pieces} />
        <div className="px-4 py-5 text-[13px] leading-normal md:px-6 xl:absolute xl:bottom-0 xl:left-0 xl:py-6 xl:pl-12 2xl:left-[calc(50%-720px)]">
          <div aria-hidden className="mb-2.5 flex gap-[3px]">
            {TONES.map((color) => (
              <span key={color} className="h-3 w-[26px] rounded-[3px]" style={{ background: color }} />
            ))}
          </div>
          {plural(total, "upcoming event")} in {active} countries.
          <br />
          Darker countries have more. <CountryList countries={countries} />
        </div>
      </div>
    </section>
  );
}
