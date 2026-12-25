import { getEvents } from "@/lib/api";
import { toApiParams, type Group, type SearchParams } from "@/lib/filters";
import { toView } from "@/lib/format";
import { PAGE_SIZE } from "@/lib/regions";
import type { EventPage } from "@/lib/types";
import { EventList } from "./EventList";
import { FilterBar } from "./FilterBar";
import { Button } from "./ui";

const KEYS = ["region", "country", "type", "price", "tags", "level", "format", "audience", "q", "from", "to"];

/** Only the filters we know, as they are in the address. */
export function readFilters(params: SearchParams): Record<string, string> {
  return Object.fromEntries(
    KEYS.flatMap((key) => {
      const value = params[key];
      const text = Array.isArray(value) ? value[0] : value;
      return text ? [[key, text]] : [];
    }),
  );
}

/** One page of events for these filters, `fixed` being those of the page itself. */
export function loadEvents(
  values: Record<string, string>,
  fixed: Record<string, string> = {},
): Promise<EventPage> {
  const params = toApiParams({ ...values, ...fixed });
  params.set("page_size", String(PAGE_SIZE));
  return getEvents(params);
}

export function FilteredEvents({
  groups,
  values,
  fixed = {},
  page,
  placeholder,
  lead,
}: {
  groups: Group[];
  values: Record<string, string>;
  fixed?: Record<string, string>;
  page: EventPage;
  placeholder: string;
  lead?: "piece" | "date";
}) {
  const query = new URLSearchParams({ ...values, ...fixed }).toString();
  const filtered = Object.keys(values).length > 0;
  return (
    <>
      <FilterBar groups={groups} values={values} placeholder={placeholder} />
      {page.items.length > 0 ? (
        <EventList
          key={query}
          first={page.items.map((e) => toView(e))}
          total={page.total}
          query={query}
          lead={lead}
        />
      ) : (
        <div className="min-h-60">
          <p className="font-display text-[26px] font-bold tracking-[-0.01em]">
            {filtered ? "No event matches these filters" : "No upcoming events yet"}
          </p>
          <p className="mt-1 text-soft">
            {filtered
              ? "Remove a filter or try another word."
              : "If you know one, tell us: it will appear here."}
          </p>
          {!filtered && (
            <Button href="/submit" className="mt-6">
              Submit an event
            </Button>
          )}
        </div>
      )}
    </>
  );
}
