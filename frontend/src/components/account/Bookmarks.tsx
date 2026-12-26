"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/client";
import { isOver, toView } from "@/lib/format";
import type { EventDetails } from "@/lib/types";
import { Cards, EventCard } from "../EventCard";
import { Message } from "../fields";
import { useSession } from "../Session";
import { ActionButton, Button } from "../ui";
import { Load, Private } from "./Private";

function List({ events, set }: { events: EventDetails[]; set: (e: EventDetails[]) => void }) {
  const { bookmarks, change } = useSession();
  const [error, setError] = useState("");
  const remove = async (id: string) => {
    setError("");
    try {
      await api(`/me/bookmarks/${id}`, "DELETE");
      set(events.filter((e) => e.id !== id));
      change({ bookmarks: bookmarks.filter((b) => b !== id) });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "This bookmark was not removed.");
    }
  };
  const row = (event: EventDetails) => (
    <EventCard key={event.id} event={toView(event)}>
      <ActionButton look="secondary" className="w-full" onClick={() => remove(event.id)}>
        Remove
      </ActionButton>
    </EventCard>
  );
  if (events.length === 0) {
    return (
      <div className="space-y-6">
        <p className="max-w-[60ch] text-lg text-soft">
          Nothing here yet. Bookmark an event and we will tell you if its date, place or price
          changes.
        </p>
        <Button href="/explore">Explore the events</Button>
      </div>
    );
  }
  const past = events.filter((e) => isOver(e));
  return (
    <>
      <Message>{error}</Message>
      <Cards>{events.filter((e) => !isOver(e)).map(row)}</Cards>
      {past.length > 0 && (
        <>
          <h2 className="mt-14 mb-6 font-display text-part-s md:text-part">Past</h2>
          <Cards>{past.map(row)}</Cards>
        </>
      )}
    </>
  );
}

export function Bookmarks() {
  return (
    <Private>
      {() => (
        <Load<EventDetails[]> path="/me/bookmarks?limit=100">
          {(events, set) => <List events={events} set={set} />}
        </Load>
      )}
    </Private>
  );
}
