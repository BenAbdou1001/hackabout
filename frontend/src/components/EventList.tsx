"use client";

import { useState } from "react";
import type { EventView } from "@/lib/types";
import { EventRow, Rows } from "./EventRow";
import { ActionButton } from "./ui";

/** Rows of events, with the next ones on demand. */
export function EventList({
  first,
  total,
  query,
  lead,
}: {
  first: EventView[];
  total: number;
  /** Filters of the list, as in the address of the page. */
  query: string;
  lead?: "piece" | "date";
}) {
  const [events, setEvents] = useState(first);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");

  const more = async () => {
    setState("loading");
    try {
      const response = await fetch(`/data/events?${query}&page=${page + 1}`);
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

  return (
    <>
      <Rows>
        {events.map((event) => (
          <EventRow key={event.slug} event={event} lead={lead} />
        ))}
      </Rows>
      {page * 20 < total && (
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 md:mt-14">
          <ActionButton onClick={more} busy={state === "loading"}>
            Load more
          </ActionButton>
          <p className="text-soft" role="status">
            {state === "failed"
              ? "These events did not load. Try again."
              : `${events.length} of ${total.toLocaleString("en-GB")} events`}
          </p>
        </div>
      )}
    </>
  );
}
