"use client";

import Link from "next/link";
import { useState } from "react";
import type { EventView } from "@/lib/types";
import { Flag } from "./Flag";
import { TypeTag } from "./TypeTag";
import { Button, Column, TEXT_LINK } from "./ui";

export type Choice = {
  name: string;
  detail: string;
  /** What the window shows: one tab per day, or a single one. */
  tabs: { name: string; href: string; events: EventView[] }[];
};

function Row({ event }: { event: EventView }) {
  return (
    <li className="relative flex items-center gap-3.5 border-t border-line py-4 first:border-t-0 md:gap-5 md:py-[18px]">
      <Flag code={event.countryCode} className="w-[52px]" />
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 text-[17px] leading-6 font-semibold tracking-[-0.01em] break-words">
          <Link href={`/event/${event.slug}`} className="underline-offset-4 after:absolute after:inset-0 hover:underline">
            {event.title}
          </Link>
        </h3>
        <p className="mt-0.5 text-sm text-soft">{event.place}</p>
      </div>
      {event.cost && <p className="font-medium text-soft max-md:hidden">{event.cost}</p>}
      <TypeTag type={event.type} className="max-md:hidden" />
    </li>
  );
}

/** Four ways to look at what is coming, next to a window with the events. */
export function Weekend({ choices, today }: { choices: Choice[]; today: number }) {
  const [chosen, setChosen] = useState(0);
  const [day, setDay] = useState(today);
  const choice = choices[chosen]!;
  const tab = choice.tabs[Math.min(day, choice.tabs.length - 1)]!;
  return (
    <section className="pt-16 md:pt-28">
      <Column>
        <h2 className="mb-6 font-display text-page-s md:mb-12 md:text-center md:text-page">
          Where will you be this weekend?
        </h2>
        <div className="grid gap-x-16 gap-y-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
          <div
            role="group"
            aria-label="What to show"
            className="flex gap-5 max-lg:-mx-5 max-lg:overflow-x-auto max-lg:px-5 max-lg:[scrollbar-width:none] lg:flex-col lg:gap-9 lg:pt-3"
          >
            {choices.map(({ name, detail }, i) => {
              const on = i === chosen;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setChosen(i);
                    setDay(i === 0 ? today : 0);
                  }}
                  className={`shrink-0 text-left transition-colors duration-150 lg:border-l-3 lg:py-0.5 lg:pl-[22px] ${on ? "border-blue max-lg:text-blue" : "border-transparent text-faint hover:text-ink"}`}
                >
                  <span className="block font-display text-[22px] leading-7 tracking-[-0.02em] lg:text-[32px] lg:leading-[38px]">
                    {name}
                  </span>
                  {on && <span className="mt-2 block text-base text-soft max-lg:hidden">{detail}</span>}
                </button>
              );
            })}
          </div>
          <div className="rounded-poster bg-window p-2">
            <div className="flex min-h-12 items-center gap-1.5 px-1.5 pt-1 pb-1.5">
              {choice.tabs.map((t) => (
                <button
                  key={t.name}
                  type="button"
                  aria-pressed={t === tab}
                  onClick={() => setDay(choice.tabs.indexOf(t))}
                  className={`h-10 rounded-[14px] px-4 font-medium whitespace-nowrap transition-colors duration-150 ${t === tab ? "bg-white" : "text-soft hover:text-ink"}`}
                >
                  {t.name}
                </button>
              ))}
              <Link href={tab.href} className={`${TEXT_LINK} ml-auto py-2 pr-2 whitespace-nowrap`}>
                <span className="max-md:hidden">See all events</span>
                <span className="md:hidden">See all</span>
              </Link>
            </div>
            {tab.events.length > 0 ? (
              <ul className="rounded-card bg-white px-3.5 py-1.5 md:px-6">
                {tab.events.map((event) => (
                  <Row key={event.slug} event={event} />
                ))}
              </ul>
            ) : (
              <div className="rounded-card bg-white px-6 py-10">
                <p className="mb-5 text-base text-soft">Nothing announced here yet</p>
                <Button href="/submit" look="secondary">
                  Submit an event
                </Button>
              </div>
            )}
          </div>
        </div>
      </Column>
    </section>
  );
}
