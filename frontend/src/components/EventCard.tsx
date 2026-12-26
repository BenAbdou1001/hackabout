import Link from "next/link";
import type { EventView } from "@/lib/types";
import { Flag } from "./Flag";
import { TypeTag } from "./TypeTag";

export function EventCard({
  event,
  local = false,
  children,
}: {
  event: EventView;
  /** All the events of the list are in the same country: the city is enough. */
  local?: boolean;
  /** Something to do with this event, at the bottom. */
  children?: React.ReactNode;
}) {
  return (
    <article className="relative flex min-w-0 flex-col gap-4 rounded-card border border-line bg-white p-5 transition-colors duration-150 hover:border-field">
      <div className="flex min-h-[26px] items-center justify-between gap-4">
        <TypeTag type={event.type} />
        {event.cost && <p className="font-medium text-soft">{event.cost}</p>}
      </div>
      <div>
        <h3 className="line-clamp-3 text-xl leading-[26px] font-semibold tracking-[-0.01em] break-words">
          {/* The link covers the whole card. */}
          <Link href={`/event/${event.slug}`} className="after:absolute after:inset-0 after:rounded-card">
            {event.cancelled ? <s>{event.title}</s> : event.title}
          </Link>
        </h3>
        <p className="mt-1 flex items-center gap-2 text-sm text-soft">
          <Flag code={event.countryCode} className="w-5" />
          <span className="truncate">{local ? event.where : event.place}</span>
        </p>
      </div>
      <p className="font-medium text-blue">{local ? event.days : event.dates}</p>
      {children && <div className="relative mt-auto">{children}</div>}
    </article>
  );
}

export function Cards({ columns = 3, children }: { columns?: 2 | 3; children: React.ReactNode }) {
  return (
    <div
      className={`grid gap-3 sm:grid-cols-2 md:gap-4 ${columns === 3 ? "lg:grid-cols-3" : ""}`}
    >
      {children}
    </div>
  );
}
