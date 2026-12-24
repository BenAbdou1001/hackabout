import Link from "next/link";
import { plural } from "@/lib/format";
import { countEvents, REGIONS } from "@/lib/regions";
import type { CountryWithCount } from "@/lib/types";
import { Column, SectionTitle } from "./ui";

export function Regions({ countries }: { countries: CountryWithCount[] }) {
  return (
    <section className="bg-sea py-16 md:pt-24 md:pb-26">
      <Column>
        <SectionTitle>Browse by region</SectionTitle>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-10 md:gap-x-18 md:gap-y-18 lg:grid-cols-3">
          {REGIONS.map(({ id, name }) => (
            <li key={id}>
              <Link href={`/explore?region=${id}`} className="group flex h-full flex-col">
                {/* eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize */}
                <img
                  src={`/map/region/${id}`}
                  alt=""
                  width={404}
                  height={256}
                  loading="lazy"
                  className="block h-auto w-full transition-transform duration-200 ease-out group-hover:-translate-y-1"
                />
                <span className="mt-4 flex flex-col justify-between gap-x-4 md:mt-6 xl:flex-row xl:items-baseline">
                  <span className="font-display text-xl leading-[1.2] font-bold tracking-[-0.01em] underline-offset-4 group-hover:underline md:text-2xl">
                    {name}
                  </span>
                  <span className="whitespace-nowrap text-soft">
                    {plural(countEvents(id, countries), "event")}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Column>
    </section>
  );
}
