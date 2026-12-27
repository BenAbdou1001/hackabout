import Link from "next/link";
import type { EventView } from "@/lib/types";
import { Flag } from "./Flag";
import { TypeTag } from "./TypeTag";

/** When and where come first: the date in large, and the flag. */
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
  const dated = /\d/.test(event.days);
  return (
    <article className="relative flex min-w-0 flex-col rounded-card border border-line bg-white p-5 transition-colors duration-150 hover:border-field">
      <div className="flex items-start justify-between gap-4">
        <p
          className={`font-display tracking-[-0.025em] ${dated ? "text-[30px] leading-[36px] text-blue" : "text-[22px] leading-[36px] text-soft"}`}
        >
          {event.days}
        </p>
        <Flag code={event.countryCode} className="w-12" />
      </div>
      <h3 className="mt-4 line-clamp-3 text-lg leading-6 font-semibold tracking-[-0.01em] break-words">
        {/* The link covers the whole card. */}
        <Link href={`/event/${event.slug}`} className="after:absolute after:inset-0 after:rounded-card">
          {event.cancelled ? <s>{event.title}</s> : event.title}
        </Link>
      </h3>
      <p className="mt-1 truncate text-soft">{local ? event.where : event.place}</p>
      <div className="mt-auto flex items-center justify-between gap-4 pt-5">
        <TypeTag type={event.type} />
        {event.cost && <p className="font-medium text-soft">{event.cost}</p>}
      </div>
      {children && <div className="relative mt-4">{children}</div>}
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
