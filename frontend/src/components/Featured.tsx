import Link from "next/link";
import type { Brand } from "@/lib/brands";
import type { EventView } from "@/lib/types";
import { Flag } from "./Flag";
import { Button, Column, SectionTitle } from "./ui";

export type FeaturedEvent = { event: EventView; brand: Brand | null };

/** The logo on the color of the event; the map around its country when we have no logo. */
function Plate({ event, brand, large }: FeaturedEvent & { large: boolean }) {
  const zoom = "transition-transform duration-300 ease-out group-hover:scale-[1.04]";
  if (!brand) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize
      <img
        src={`/map/window/${event.countryCode}?size=${large ? "large" : "small"}`}
        alt=""
        className={`size-full object-cover ${zoom}`}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already at the right size
    <img
      src={`/logos/${brand.logo}`}
      alt=""
      width={brand.width}
      height={brand.height}
      className={`h-auto max-h-[56%] w-[70%] object-contain ${zoom}`}
    />
  );
}

function Card({ large = false, ...item }: FeaturedEvent & { large?: boolean }) {
  const { event, brand } = item;
  return (
    <article className="group relative flex flex-col">
      <div
        style={{ background: brand?.plate ?? "var(--color-sea)" }}
        className={`grid place-items-center overflow-hidden rounded-xl ${large ? "aspect-16/10 lg:aspect-auto lg:min-h-[420px] lg:flex-1" : "aspect-16/10"}`}
      >
        <Plate {...item} large={large} />
      </div>
      <div className="mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3
            className={`font-display leading-[1.2] font-bold tracking-[-0.01em] break-words ${large ? "text-[28px] md:text-[44px]" : "line-clamp-2 text-xl md:text-2xl"}`}
          >
            <Link
              href={`/event/${event.slug}`}
              className="underline-offset-4 after:absolute after:inset-0 group-hover:underline"
            >
              {event.title}
            </Link>
          </h3>
          <p className="mt-1.5 flex items-center gap-2 text-soft">
            <Flag code={event.countryCode} className="w-6 self-start max-md:mt-[3px] md:mt-[3px]" />
            <span>
              {event.where}, {event.dates}
              {large && `. ${event.price}`}
            </span>
          </p>
        </div>
        {large && event.registerUrl && (
          <Button
            href={event.registerUrl}
            className="relative"
            label={`Register for ${event.title}`}
          >
            Register
          </Button>
        )}
      </div>
    </article>
  );
}

/** Picked by hand with `make feature`, ordered by fame. Nothing is shown when there is none. */
export function Featured({ events }: { events: FeaturedEvent[] }) {
  const [first, ...others] = events;
  if (!first) return null;
  return (
    <section className="pt-16 md:pt-28">
      <Column>
        <SectionTitle>Featured events</SectionTitle>
        <div className={`grid gap-x-4 gap-y-10 ${others.length ? "lg:grid-cols-2" : ""}`}>
          <Card {...first} large />
          {others.length > 0 && (
            <div className="grid content-start gap-x-4 gap-y-8 sm:grid-cols-2">
              {others.map((item) => (
                <Card key={item.event.slug} {...item} />
              ))}
            </div>
          )}
        </div>
      </Column>
    </section>
  );
}
