"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { api } from "@/lib/client";
import { isOver, toView } from "@/lib/format";
import { fieldNames } from "@/lib/labels";
import type { MyEvent } from "@/lib/types";
import { Message } from "../fields";
import { ActionButton, Button } from "../ui";
import { Load, Private } from "./Private";
import { useForm } from "./useForm";

const STATUS: Record<string, string> = {
  pending: "Not on the site yet: waiting for our check",
  published: "Published",
  rejected: "Not accepted",
  to_confirm: "To confirm",
  cancelled: "Cancelled",
};

function Row({ event, onChange }: { event: MyEvent; onChange: (event: MyEvent | null) => void }) {
  const view = toView(event);
  const form = useForm();
  const dialog = useRef<HTMLDialogElement>(null);
  const isPublic = ["published", "to_confirm", "cancelled"].includes(event.status);
  const editable = ["pending", "published", "to_confirm"].includes(event.status);
  const withdraw = ["pending", "rejected"].includes(event.status);
  const cancel = ["published", "to_confirm"].includes(event.status) && !isOver(event);

  const confirm = () =>
    form.run(async () => {
      if (withdraw) {
        await api(`/me/events/${event.id}`, "DELETE");
        dialog.current?.close();
        onChange(null);
      } else {
        const saved = await api<MyEvent>(`/me/events/${event.id}/cancel`, "POST");
        dialog.current?.close();
        onChange(saved);
      }
    });

  return (
    <li className="grid gap-x-8 gap-y-4 border-b border-line py-6 md:grid-cols-[1fr_auto]">
      <div className="min-w-0">
        <h2 className="font-display text-[26px] leading-[1.2] font-bold tracking-[-0.01em] break-words">
          {isPublic ? (
            <Link href={`/event/${event.slug}`} className="underline-offset-4 hover:underline">
              {event.title}
            </Link>
          ) : (
            event.title
          )}
        </h2>
        <p className="mt-1 text-soft">
          {view.what}, {view.dates}
        </p>
        <p className="font-semibold">{STATUS[event.status] ?? event.status}</p>
        {event.pending_changes.length > 0 && (
          <p className="text-soft">Changes we are checking: {fieldNames(event.pending_changes)}</p>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {editable && (
          <Button href={`/my-events/${event.id}`} look="secondary" label={`Edit ${event.title}`}>
            Edit
          </Button>
        )}
        {(withdraw || cancel) && (
          <ActionButton look="secondary" onClick={() => dialog.current?.showModal()}>
            {withdraw ? "Delete" : "Cancel the event"}
          </ActionButton>
        )}
      </div>
      <dialog
        ref={dialog}
        aria-label={withdraw ? "Delete this event" : "Cancel this event"}
        className="m-auto w-[440px] max-w-[calc(100vw-2rem)] rounded-xl bg-white shadow-panel backdrop:bg-ink/40"
      >
        <div className="space-y-5 p-6">
          <h2 className="font-display text-[26px] leading-[1.2] font-bold tracking-[-0.01em]">
            {withdraw ? "Delete" : "Cancel"} {event.title}?
          </h2>
          <p>
            {withdraw
              ? "It will not appear on the site. This cannot be undone."
              : "Its page will say so at once, and everyone who bookmarked it is told. This cannot be undone."}
          </p>
          <Message>{form.message}</Message>
          <div className="flex flex-wrap gap-2">
            <ActionButton busy={form.busy} onClick={confirm}>
              {withdraw ? "Delete it" : "Cancel the event"}
            </ActionButton>
            <ActionButton look="secondary" onClick={() => dialog.current?.close()}>
              Keep it
            </ActionButton>
          </div>
        </div>
      </dialog>
    </li>
  );
}

function List({ events, set }: { events: MyEvent[]; set: (events: MyEvent[]) => void }) {
  const [message, setMessage] = useState("");
  return (
    <div className="space-y-8">
      <Button href="/submit">Submit an event</Button>
      <Message>{message}</Message>
      {events.length === 0 ? (
        <p className="max-w-[60ch] text-lg text-soft">
          You have not submitted an event yet. It takes a few minutes, and it is free.
        </p>
      ) : (
        <ul className="border-t border-ink">
          {events.map((event) => (
            <Row
              key={event.id}
              event={event}
              onChange={(next) => {
                setMessage(`${event.title} is ${next ? "cancelled" : "deleted"}.`);
                set(
                  next
                    ? events.map((e) => (e.id === event.id ? next : e))
                    : events.filter((e) => e.id !== event.id),
                );
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

export function MyEvents() {
  return (
    <Private>
      {() => (
        <Load<MyEvent[]> path="/me/events?limit=100">
          {(events, set) => <List events={events} set={set} />}
        </Load>
      )}
    </Private>
  );
}
