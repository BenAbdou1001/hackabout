"use client";

import { useState } from "react";
import type { EventView } from "@/lib/types";
import { Cards, EventCard } from "./EventCard";
import { ActionButton } from "./ui";

/** Rows of events, with the next ones on demand. */
export function EventList({
  first,
  total,
  query,
  size,
  columns,
  local,
  children,
}: {
  first: EventView[];
  total: number;
  /** Filters of the list, as in the address of the page. */
  query: string;
  /** Cards of one page. */
  size: number;
  columns?: 2 | 3;
  local?: boolean;
  /** Next to "Load more". */
  children?: React.ReactNode;
}) {
  const [events, setEvents] = useState(first);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");

  const more = async () => {
    setState("loading");
    try {
      const response = await fetch(`/data/events?${query}&size=${size}&page=${page + 1}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const next: EventView[] = await response.json();
      // The list may have moved since the first page: never show an event twice.
      setEvents((shown) => {
        const known = new Set(shown.map((e) => e.slug));
        return [...shown, ...next.filter((e) => !known.has(e.slug))];
      });
      setPage(page + 1);
      setState("idle");
    } catch {
      setState("failed");
    }
  };

  const left = page * size < total;
  return (
    <>
      <Cards columns={columns}>
        {events.map((event) => (
          <EventCard key={event.slug} event={event} local={local} />
        ))}
      </Cards>
      {(left || children) && (
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 md:mt-7">
          {left && (
            <>
              <ActionButton look="secondary" onClick={more} busy={state === "loading"} className="max-md:w-full">
                Load more
              </ActionButton>
              <p className="text-sm text-soft max-md:w-full max-md:text-center" role="status">
                {state === "failed"
                  ? "These events did not load. Try again."
                  : `${events.length} of ${total.toLocaleString("en-GB")} events`}
              </p>
            </>
          )}
          {children}
        </div>
      )}
    </>
  );
}
