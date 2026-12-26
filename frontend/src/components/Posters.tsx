import Link from "next/link";
import type { Brand } from "@/lib/brands";
import type { EventView } from "@/lib/types";
import { Column } from "./ui";

export type Poster = { event: EventView; brand: Brand | null };

/** Every logo covers about the same surface, whatever its shape. */
export function logoSize({ width, height }: Brand, surface: number, widest: number) {
  const ratio = width / height;
  const w = Math.min(widest, Math.sqrt(surface * ratio));
  return { width: Math.round(w), height: Math.round(w / ratio) };
}

/** Picked by hand with `make feature`. Nothing is shown when there is none. */
export function Posters({ posters }: { posters: Poster[] }) {
  if (posters.length === 0) return null;
  return (
    <section className="pt-16 md:pt-28">
      <Column>
        <h2 className="mb-5 font-display text-page-s md:mb-10 md:text-center md:text-page">
          Big ones to plan for
        </h2>
        <ul className="flex gap-3 max-xl:-mx-5 max-xl:snap-x max-xl:scroll-px-5 max-xl:overflow-x-auto max-xl:px-5 max-xl:[scrollbar-width:none] md:max-xl:-mx-8 md:max-xl:px-8 xl:gap-4">
          {posters.map(({ event, brand }) => (
            <li
              key={event.slug}
              className={`group relative flex w-[250px] shrink-0 snap-start flex-col rounded-poster px-5 pb-[22px] xl:w-0 xl:flex-1 ${brand ? "" : "bg-dots text-white"}`}
              style={brand ? { background: brand.plate, color: brand.text } : undefined}
            >
              <div className="grid h-60 place-items-center">
                {brand ? (
                  // eslint-disable-next-line @next/next/no-img-element -- already at the right size
                  <img
                    src={`/logos/${brand.logo}`}
                    alt=""
                    {...logoSize(brand, 8000, 190)}
                    className="transition-transform duration-300 ease-out group-hover:scale-105"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize
                  <img src="/brand/mark.svg" alt="" width={96} height={96} />
                )}
              </div>
              <h3 className="mt-1 truncate font-display text-[26px] leading-8 tracking-[-0.025em]">
                <Link href={`/event/${event.slug}`} className="after:absolute after:inset-0 after:rounded-poster">
                  {event.title.length > 14 && brand ? brand.name : event.title}
                </Link>
              </h3>
              <p className="mt-1 truncate text-sm font-medium" style={{ color: brand?.soft }}>
                {event.where}, {event.dates}
              </p>
            </li>
          ))}
        </ul>
      </Column>
    </section>
  );
}
