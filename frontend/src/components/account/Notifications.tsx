"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiError } from "@/lib/client";
import { fieldNames } from "@/lib/labels";
import type { Notification } from "@/lib/types";
import { Message } from "../fields";
import { useSession } from "../Session";
import { ActionButton } from "../ui";
import { Load, Private } from "./Private";

type Page = { items: Notification[]; unread: number };
const STEP = 30;

function textOf({ type, fields }: Notification): string {
  switch (type) {
    case "event_changed":
      return fields.length ? `Changed: ${fieldNames(fields)}.` : "This event changed.";
    case "event_cancelled":
      return "This event is cancelled.";
    case "event_to_confirm":
      return "The page that announced this event is gone. Check with the organizer.";
    case "event_confirmed":
      return "This event is confirmed again.";
    case "submission_approved":
      return "Your event is published.";
    case "submission_rejected":
      return "Your event was not accepted.";
    case "change_approved":
      return `Your change is published: ${fieldNames(fields)}.`;
    case "change_rejected":
      return `Your change was not accepted: ${fieldNames(fields)}.`;
    default:
      return "Something changed.";
  }
}

/** The public page does not exist for an event that was refused. */
const linkOf = (n: Notification) =>
  /^(submission|change)_/.test(n.type) ? "/my-events" : `/event/${n.event.slug}`;

function List({ page, set }: { page: Page; set: (page: Page) => void }) {
  const { change } = useSession();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(page.items.length === STEP);

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };
  const read = (id?: string) =>
    attempt(async () => {
      await api(id ? `/me/notifications/${id}/read` : "/me/notifications/read", "POST");
      const now = new Date().toISOString();
      const items = page.items.map((n) => (!id || n.id === id ? { ...n, read_at: n.read_at ?? now } : n));
      const unread = id ? Math.max(0, page.unread - 1) : 0;
      set({ items, unread });
      change({ unread });
    });
  const more = () =>
    attempt(async () => {
      const next = await api<Page>(`/me/notifications?limit=${STEP}&offset=${page.items.length}`);
      const known = new Set(page.items.map((n) => n.id));
      set({ ...next, items: [...page.items, ...next.items.filter((n) => !known.has(n.id))] });
      setFull(next.items.length === STEP);
    });

  if (page.items.length === 0) {
    return (
      <p className="max-w-[60ch] text-lg text-soft">
        No notifications. You will be told here when an event you bookmarked changes, or when your
        own event is published.
      </p>
    );
  }
  return (
    <div className="max-w-[840px]">
      {page.unread > 0 && (
        <ActionButton look="secondary" className="mb-6" busy={busy} onClick={() => read()}>
          Mark all as read
        </ActionButton>
      )}
      <Message>{error}</Message>
      <ul className="border-t border-line">
        {page.items.map((n) => (
          <li key={n.id} className="border-b border-line">
            <Link
              href={linkOf(n)}
              onClick={() => !n.read_at && void read(n.id)}
              className="group grid gap-x-8 py-5 md:grid-cols-[1fr_auto]"
            >
              <span className="min-w-0">
                <span
                  className={`block text-xl leading-[26px] tracking-[-0.01em] break-words underline-offset-4 group-hover:underline ${n.read_at ? "font-medium text-soft" : "font-semibold"}`}
                >
                  {!n.read_at && (
                    <span className="mr-2 rounded-full bg-blue px-2 py-0.5 align-middle text-[13px] font-medium text-white">
                      New
                    </span>
                  )}
                  {n.event.title}
                </span>
                <span className="mt-1 block text-soft">{textOf(n)}</span>
              </span>
              <time dateTime={n.created_at} className="text-soft">
                {new Date(n.created_at).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </time>
            </Link>
          </li>
        ))}
      </ul>
      {full && (
        <ActionButton look="secondary" className="mt-8" busy={busy} onClick={more}>
          Load more
        </ActionButton>
      )}
    </div>
  );
}

export function Notifications() {
  return (
    <Private>
      {() => (
        <Load<Page> path={`/me/notifications?limit=${STEP}`}>
          {(page, set) => <List page={page} set={set} />}
        </Load>
      )}
    </Private>
  );
}
