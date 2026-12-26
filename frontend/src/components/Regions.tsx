import Link from "next/link";
import { plural } from "@/lib/format";
import { countriesOf, REGIONS, type RegionId } from "@/lib/regions";
import type { CountryWithCount } from "@/lib/types";
import { Flag } from "./Flag";
import { Column } from "./ui";

const COLORS: Record<RegionId, string> = {
  europe: "bg-[#e3eaff]",
  americas: "bg-[#fbe1e6]",
  asia: "bg-[#fdefc8]",
  africa: "bg-[#ddf3e7]",
  mena: "bg-[#fbe1e6]",
  oceania: "bg-[#e3eaff]",
};

/** The card opens the events of the region, each flag opens a country. */
export function Regions({ countries }: { countries: CountryWithCount[] }) {
  return (
    <section className="pt-16 pb-18 md:pt-28 md:pb-24">
      <Column>
        <h2 className="mb-5 font-display text-page-s md:mb-10 md:text-center md:text-page">
          Pick a corner of the world
        </h2>
        <ul className="grid gap-2.5 md:grid-cols-2 md:gap-4 lg:grid-cols-4">
          {REGIONS.map(({ id, name }, i) => {
            const large = i < 2;
            const own = countriesOf(id, countries);
            const total = own.reduce((sum, c) => sum + c.upcoming_events, 0);
            const top = own
              .filter((c) => c.upcoming_events > 0)
              .toSorted((a, b) => b.upcoming_events - a.upcoming_events)
              .slice(0, 5);
            return (
              <li
                key={id}
                className={`relative flex flex-col justify-between gap-3.5 rounded-poster p-[18px] md:p-7 ${COLORS[id]} ${large ? "md:min-h-[253px] lg:col-span-2" : "md:min-h-[225px]"}`}
              >
                <div>
                  <h3
                    className={`font-display text-[30px] leading-9 ${large ? "tracking-[-0.03em] md:text-[52px] md:leading-14" : "tracking-[-0.025em]"}`}
                  >
                    <Link
                      href={`/explore?region=${id}`}
                      className="underline-offset-4 after:absolute after:inset-0 after:rounded-poster hover:underline hover:decoration-1"
                    >
                      {name}
                    </Link>
                  </h3>
                  <p className="mt-1.5 text-base text-soft">{plural(total, "event")}</p>
                </div>
                <ul className="flex gap-2">
                  {top.map((c) => (
                    <li key={c.code}>
                      <Link
                        href={`/country/${c.code.toLowerCase()}`}
                        prefetch={false}
                        aria-label={`${c.name}, ${plural(c.upcoming_events, "event")}`}
                        title={`${c.name}, ${plural(c.upcoming_events, "event")}`}
                        className="relative z-10 block transition-transform duration-200 ease-out before:absolute before:-inset-1 hover:-translate-y-1"
                      >
                        <Flag code={c.code} className={`w-8 ${large ? "md:w-[52px]" : "md:w-9"}`} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </Column>
    </section>
  );
}
