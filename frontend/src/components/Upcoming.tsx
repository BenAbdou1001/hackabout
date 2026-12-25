import { plural } from "@/lib/format";
import type { EventView } from "@/lib/types";
import { EventRow, Rows } from "./EventRow";
import { Button, Column, SectionTitle } from "./ui";

export function Upcoming({ events, total }: { events: EventView[]; total: number }) {
  return (
    <section className="py-16 md:py-28">
      <Column>
        <SectionTitle>Upcoming events</SectionTitle>
        {events.length === 0 && <p className="text-soft">No upcoming events yet.</p>}
        <Rows>
          {events.map((event) => (
            <EventRow key={event.slug} event={event} />
          ))}
        </Rows>
        <Button href="/explore" className="mt-10 md:mt-14">
          Explore all {plural(total, "event")}
        </Button>
      </Column>
    </section>
  );
}
