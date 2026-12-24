"use client";

import { useCallback, useMemo, useState } from "react";
import { plural } from "@/lib/format";
import { TONES } from "@/lib/tones";
import { Column } from "../ui";
import { CountryList } from "./CountryList";
import { PuzzleMap } from "./PuzzleMap";
import { SearchBox } from "./SearchBox";
import { clampView, focusOn, HOME, toPieces, WORLD, type MapCountry, type Size, type View } from "./world";

export function Hero({ countries, total }: { countries: MapCountry[]; total: number }) {
  const pieces = useMemo(() => toPieces(countries), [countries]);
  const [size, setSize] = useState<Size>({ width: WORLD.width, height: WORLD.height });
  const [view, setView] = useState<View>(HOME);
  const [picked, setPicked] = useState<{ code: string | null; byKeyboard: boolean }>({
    code: null,
    byKeyboard: false,
  });

  const onSize = useCallback((next: Size) => {
    setSize(next);
    setView((v) => clampView(v, next));
  }, []);
  const onPick = useCallback(
    (code: string | null, byKeyboard = false) => setPicked({ code, byKeyboard }),
    [],
  );
  /** From the search or the list: the country may be out of sight or too small to see. */
  const showCountry = (code: string) => {
    const piece = pieces.find((p) => p.code === code);
    if (piece) setView((v) => focusOn(piece, v, size));
    onPick(code, true);
    document.getElementById("map")?.scrollIntoView({ block: "nearest" });
  };

  const active = countries.filter((c) => c.events > 0).length;
  return (
    <section className="bg-sea pb-8 xl:pb-10">
      <Column className="relative">
        <h1 className="pt-4 font-display text-[40px] leading-[0.98] font-bold tracking-[-0.025em] md:text-[56px] xl:pt-5 xl:text-[88px]">
          Discover tech events <br className="hidden sm:block" />
          happening around the world.
        </h1>
        <SearchBox
          countries={countries}
          onPick={showCountry}
          className="z-20 mt-6 lg:absolute lg:bottom-0 lg:left-1/2 lg:mt-0 lg:w-[400px] lg:-translate-x-1/2 xl:w-[440px]"
        />
        <div id="map" className="-mx-4 mt-4 scroll-mt-4 md:mx-0">
          <PuzzleMap
            pieces={pieces}
            picked={picked.code}
            byKeyboard={picked.byKeyboard}
            view={view}
            size={size}
            onPick={onPick}
            onView={setView}
            onSize={onSize}
          />
        </div>
        <div className="mt-4 text-[13px] leading-normal md:absolute md:bottom-0 md:mt-0">
          <div aria-hidden className="mb-2.5 flex gap-[3px]">
            {TONES.map((color) => (
              <span key={color} className="h-3 w-[26px] rounded-[3px]" style={{ background: color }} />
            ))}
          </div>
          {plural(total, "upcoming event")} in {active} countries.
          <br />
          Darker countries have more. <CountryList countries={countries} onPick={showCountry} />
        </div>
      </Column>
    </section>
  );
}
