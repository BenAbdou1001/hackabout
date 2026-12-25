import Link from "next/link";
import { plural } from "@/lib/format";
import { countriesOf, REGIONS } from "@/lib/regions";
import type { CountryWithCount } from "@/lib/types";
import { Flag } from "./Flag";
import { Column, SectionTitle } from "./ui";

const SHOWN = 5;

/** The names do the work: the continent opens its events, each flag opens a country. */
export function Regions({ countries }: { countries: CountryWithCount[] }) {
  return (
    <section className="bg-sea py-16 md:py-24">
      <Column>
        <SectionTitle>Browse by continent</SectionTitle>
        <ul className="border-b border-ink">
          {REGIONS.map(({ id, name }) => {
            const own = countriesOf(id, countries);
            const total = own.reduce((sum, c) => sum + c.upcoming_events, 0);
            const top = own
              .filter((c) => c.upcoming_events > 0)
              .toSorted((a, b) => b.upcoming_events - a.upcoming_events)
              .slice(0, SHOWN);
            return (
              <li
                key={id}
                className="group relative flex flex-col gap-x-8 gap-y-3 border-t border-ink py-5 md:flex-row md:items-center md:py-6"
              >
                <Link
                  href={`/explore?region=${id}`}
                  className="flex min-w-0 flex-1 items-baseline justify-between gap-6 after:absolute after:inset-0"
                >
                  <span className="font-display text-[32px] leading-none font-bold tracking-[-0.025em] transition duration-200 ease-out group-hover:text-picked md:text-[48px] md:group-hover:translate-x-3 xl:text-[64px]">
                    {name}
                  </span>
                  <span className="whitespace-nowrap text-soft">{plural(total, "event")}</span>
                </Link>
                <ul className="flex gap-2 md:w-[312px] md:shrink-0 md:justify-end">
                  {top.map((c) => (
                    <li key={c.code}>
                      <Link
                        href={`/country/${c.code.toLowerCase()}`}
                        prefetch={false}
                        aria-label={`${c.name}, ${plural(c.upcoming_events, "event")}`}
                        className="peer relative z-10 block transition-transform duration-200 ease-out hover:-translate-y-1"
                      >
                        <Flag code={c.code} className="w-12 md:w-14" />
                      </Link>
                      <span
                        aria-hidden
                        className="pointer-events-none absolute right-0 bottom-full z-20 -mb-2 hidden rounded-md bg-ink px-2.5 py-1 text-[13px] whitespace-nowrap text-white md:peer-hover:block md:peer-focus-visible:block"
                      >
                        {c.name}, {plural(c.upcoming_events, "event")}
                      </span>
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
