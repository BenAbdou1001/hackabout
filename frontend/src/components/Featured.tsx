import Link from "next/link";
import type { EventView } from "@/lib/types";
import { Button, Column, SectionTitle } from "./ui";

function Card({
  event,
  large = false,
  night = false,
}: {
  event: EventView;
  large?: boolean;
  night?: boolean;
}) {
  return (
    <article className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize */}
      <img
        src={`/map/window/${event.countryCode}?size=${large ? "large" : "small"}${night ? "&night" : ""}`}
        alt=""
        width={large ? 888 : 440}
        height={large ? 512 : 196}
        className="block h-auto w-full rounded-xl"
      />
      <div className={`flex items-start justify-between gap-4 ${large ? "mt-5" : "mt-4"}`}>
        <div className="min-w-0">
          <h3
            className={`font-display leading-[1.2] font-bold tracking-[-0.01em] break-words ${large ? "text-[28px] md:text-[44px]" : "text-2xl"}`}
          >
            <Link
              href={`/event/${event.slug}`}
              className="underline-offset-4 after:absolute after:inset-0 hover:underline"
            >
              {event.title}
            </Link>
          </h3>
          <p className="mt-1 text-soft">
            {event.where}, {event.dates}. {event.price}.
          </p>
        </div>
        {event.registerUrl && (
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

/** Events picked by hand with `make feature`. Nothing is shown when there is none. */
export function Featured({ events }: { events: EventView[] }) {
  const [first, ...others] = events;
  if (!first) return null;
  return (
    <section className="pt-16 md:pt-28">
      <Column>
        <SectionTitle>Featured events</SectionTitle>
        <div
          className={`grid gap-x-4 gap-y-10 ${others.length ? "lg:grid-cols-[888fr_440fr]" : ""}`}
        >
          <Card event={first} large />
          {others.length > 0 && (
            <div className="grid content-start gap-10 md:max-lg:grid-cols-2 md:max-lg:gap-4">
              {others.map((event, i) => (
                <Card key={event.slug} event={event} night={i === 0} />
              ))}
            </div>
          )}
        </div>
      </Column>
    </section>
  );
}
