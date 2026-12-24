import Link from "next/link";
import type { EventView } from "@/lib/types";
import { Silhouette } from "./Silhouette";
import { Button } from "./ui";

export function EventRow({ event }: { event: EventView }) {
  return (
    <article className="relative flex gap-4 md:gap-8">
      <Silhouette
        code={event.online ? null : event.countryCode}
        className="size-16 shrink-0 md:size-26"
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{event.dates}</p>
        <h3 className="mt-0.5 mb-1.5 font-display text-[22px] leading-[1.2] font-bold tracking-[-0.01em] break-words md:text-[26px]">
          {/* The link covers the whole row; the button stays above it. */}
          <Link
            href={`/event/${event.slug}`}
            className="underline-offset-4 after:absolute after:inset-0 hover:underline"
          >
            {event.cancelled ? <s>{event.title}</s> : event.title}
          </Link>
        </h3>
        <p className="text-soft">{event.what}</p>
        <p className="line-clamp-2 text-soft">{event.audience}</p>
        <div className="mt-3 flex min-h-11 items-center justify-between gap-4">
          <p className="font-semibold">{event.price}</p>
          {event.registerUrl && (
            <Button
              href={event.registerUrl}
              look="secondary"
              className="relative"
              label={`Register for ${event.title}`}
            >
              Register
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
