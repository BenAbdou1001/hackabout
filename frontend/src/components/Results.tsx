import { toView } from "@/lib/format";
import type { EventPage } from "@/lib/types";
import { EventList } from "./EventList";
import { Button } from "./ui";

/** The events of a page with filters, or what to do when there is none. */
export function Results({
  page,
  values,
  fixed = {},
  size,
  columns,
  local,
  children,
}: {
  page: EventPage;
  values: Record<string, string>;
  /** Filters of the page itself, that nobody can remove. */
  fixed?: Record<string, string>;
  size: number;
  columns?: 2 | 3;
  local?: boolean;
  children?: React.ReactNode;
}) {
  const query = new URLSearchParams({ ...values, ...fixed }).toString();
  if (page.items.length > 0) {
    return (
      <EventList
        key={query}
        first={page.items.map((e) => toView(e))}
        total={page.total}
        {...{ query, size, columns, local }}
      >
        {children}
      </EventList>
    );
  }
  const filtered = Object.keys(values).length > 0;
  return (
    <div className="min-h-60 rounded-card bg-pale p-6 md:p-8">
      <p className="font-display text-sub">
        {filtered ? "No event matches your search" : "No upcoming events yet"}
      </p>
      <p className="mt-2 mb-6 text-base text-soft">
        {children
          ? "Try a wider area, or remove a filter"
          : filtered
            ? "Remove a filter or try another word"
            : "If you know one, tell us and it will appear here"}
      </p>
      {children ?? (!filtered && <Button href="/submit">Submit an event</Button>)}
    </div>
  );
}
