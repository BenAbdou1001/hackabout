import { plural } from "@/lib/format";
import type { EventView } from "@/lib/types";
import { EventRow } from "./EventRow";
import { Button, Column, SectionTitle } from "./ui";

export function Upcoming({ events, total }: { events: EventView[]; total: number }) {
  return (
    <section className="py-16 md:py-28">
      <Column>
        <SectionTitle>Upcoming events</SectionTitle>
        {events.length === 0 && <p className="text-soft">No upcoming events yet.</p>}
        <div className="grid gap-x-18 gap-y-10 md:gap-y-14 lg:grid-cols-2">
          {events.map((event) => (
            <EventRow key={event.slug} event={event} />
          ))}
        </div>
        <Button href="/explore" className="mt-10 md:mt-14">
          Explore all {plural(total, "event")}
        </Button>
      </Column>
    </section>
  );
}
