import Link from "next/link";
import type { EventView } from "@/lib/types";
import { Silhouette } from "./Silhouette";
import { Button } from "./ui";

export function EventRow({
  event,
  lead = "piece",
  children,
}: {
  event: EventView;
  /** What starts the row: the piece of the country, or the date when they all share it. */
  lead?: "piece" | "date";
  /** Replaces the Register button. */
  children?: React.ReactNode;
}) {
  return (
    <article className={`relative flex gap-4 ${lead === "piece" ? "md:gap-8" : "max-md:flex-col max-md:gap-1 md:gap-6"}`}>
      {lead === "piece" ? (
        <Silhouette
          code={event.online ? null : event.countryCode}
          className="size-16 shrink-0 md:size-26"
        />
      ) : (
        <p className="w-34 shrink-0 font-display text-xl leading-[1.2] font-bold tracking-[-0.01em] md:text-[26px]">
          {event.days}
        </p>
      )}
      <div className="min-w-0 flex-1">
        {lead === "piece" && <p className="mb-0.5 font-semibold">{event.dates}</p>}
        <h3 className="mb-1.5 line-clamp-4 font-display text-[22px] leading-[1.2] font-bold tracking-[-0.01em] break-words md:text-[26px]">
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
          {children ??
            (event.registerUrl && (
              <Button
                href={event.registerUrl}
                look="secondary"
                className="relative"
                label={`Register for ${event.title}`}
              >
                Register
              </Button>
            ))}
        </div>
      </div>
    </article>
  );
}

export function Rows({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-x-18 gap-y-10 md:gap-y-14 lg:grid-cols-2">{children}</div>;
}
