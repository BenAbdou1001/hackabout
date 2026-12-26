import Link from "next/link";
import { plural } from "@/lib/format";
import type { CountryWithCount } from "@/lib/types";
import { CountryChip } from "./CountryChip";

type Side = "left" | "right";
export type Spot = { code: string; side: Side; phone?: Side };

/** Where these countries are on the drawing of the globe, in percent. */
const PLACES: Record<string, [x: number, y: number]> = {
  DE: [35.99, 13.2],
  ES: [25.66, 19.93],
  IN: [81.73, 33.12],
  DZ: [25.63, 29.6],
  PK: [73.42, 28.13],
  NG: [26.51, 44.3],
};

/** The dotted globe, with the number of events of a few countries. */
export function Globe({
  countries,
  spots,
  className = "",
}: {
  countries: CountryWithCount[];
  spots: (Spot & { on: "phone" | "wide" | "all" })[];
  className?: string;
}) {
  return (
    <div className={`aspect-square rounded-full ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize */}
      <img src="/brand/globe.svg" alt="" width={1360} height={1360} className="size-full" />
      {spots.map(({ code, side, on }, i) => {
        const country = countries.find((c) => c.code === code);
        const at = PLACES[code];
        if (!country?.upcoming_events || !at) return null;
        const root = Math.sqrt(country.upcoming_events);
        const shown = { phone: "lg:hidden", wide: "max-lg:hidden", all: "" }[on];
        return (
          <div
            key={`${code}-${side}`}
            className={`absolute flex h-0 w-0 items-center ${side === "left" ? "justify-end" : ""} ${shown}`}
            style={{ left: `${at[0]}%`, top: `${at[1]}%` }}
          >
            <Link
              href={`/country/${code.toLowerCase()}`}
              aria-label={`${country.name}, ${plural(country.upcoming_events, "event")}`}
              className={`pop group flex shrink-0 items-center gap-2.5 [--pin:var(--phone)] lg:[--pin:var(--wide)] ${side === "left" ? "mr-[calc(var(--pin)/-2)] flex-row-reverse" : "ml-[calc(var(--pin)/-2)]"}`}
              style={
                {
                  "--turn": i,
                  "--phone": `${8 + 1.35 * root}px`,
                  "--wide": `${12 + 1.1 * root}px`,
                } as React.CSSProperties
              }
            >
              <span className="size-(--pin) shrink-0 rounded-full bg-blue ring-3 ring-white transition-transform duration-200 group-hover:scale-125" />
              <CountryChip
                code={code}
                name={country.name}
                detail={country.upcoming_events.toLocaleString("en-GB")}
              />
            </Link>
          </div>
        );
      })}
    </div>
  );
}
