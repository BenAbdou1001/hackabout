"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { plural } from "@/lib/format";
import type { EventView } from "@/lib/types";
import { Flag } from "../Flag";
import { Button } from "../ui";
import { Prefetch } from "./Prefetch";
import type { MapCountry } from "./world";

type State = "loading" | "failed" | EventView[];

/** For fingers, which cannot hover: next to the country, or at the bottom of a phone. */
export function CountryPanel({
  country,
  position,
  onClose,
}: {
  country: MapCountry;
  position: { left: number; top: number };
  onClose: () => void;
}) {
  const [events, setEvents] = useState<State>("loading");
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!country.events) return;
    const controller = new AbortController();
    fetch(`/data/country/${country.code}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setEvents)
      .catch(() => !controller.signal.aborted && setEvents("failed"));
    return () => controller.abort();
  }, [country]);

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      role="dialog"
      aria-label={country.name}
      style={position}
      className="z-20 bg-white p-5 shadow-panel transition-opacity duration-200 ease-out starting:opacity-0 max-md:fixed max-md:inset-x-0! max-md:top-auto! max-md:bottom-0 max-md:rounded-t-xl max-md:pb-[max(1.25rem,env(safe-area-inset-bottom))] md:absolute md:w-[300px] md:rounded-xl"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-lg hover:bg-hover"
      >
        <X size={20} strokeWidth={1.75} />
      </button>
      <h2
        ref={title}
        tabIndex={-1}
        className="flex items-center gap-3 pr-10 font-display text-[26px] leading-[1.2] font-bold tracking-[-0.01em] outline-none"
      >
        <Flag code={country.code} className="w-9" />
        {country.name}
      </h2>
      <p className="text-soft">
        {country.events ? plural(country.events, "upcoming event") : "No upcoming events yet"}
      </p>
      {country.events > 0 && (
        <div className="mt-4 min-h-[108px] space-y-3" aria-live="polite">
          {events === "loading" &&
            [0, 1].map((i) => (
              <div key={i} aria-hidden className="space-y-2 pt-1">
                <div className="h-3.5 w-4/5 rounded bg-hover" />
                <div className="h-3 w-1/2 rounded bg-hover" />
              </div>
            ))}
          {events === "failed" && <p className="text-soft">These events did not load.</p>}
          {Array.isArray(events) &&
            events.map((event) => (
              <Link key={event.slug} href={`/event/${event.slug}`} className="group block">
                <span className="line-clamp-2 leading-snug font-semibold underline-offset-4 group-hover:underline">
                  {event.title}
                </span>
                <span className="block text-[13px] text-soft">
                  {event.where}, {event.dates}
                </span>
              </Link>
            ))}
        </div>
      )}
      <Prefetch href={`/country/${country.code.toLowerCase()}`} />
      {country.events ? (
        <Button href={`/country/${country.code.toLowerCase()}`} className="mt-4 w-full">
          See all in {country.name}
        </Button>
      ) : (
        <Button href="/submit" className="mt-4 w-full">
          Submit an event
        </Button>
      )}
    </div>
  );
}
