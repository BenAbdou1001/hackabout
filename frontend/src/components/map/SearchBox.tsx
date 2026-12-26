"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { plural } from "@/lib/format";
import type { EventView } from "@/lib/types";
import { Flag } from "../Flag";
import { ScopeSwitch } from "../ScopeSwitch";
import { ActionButton } from "../ui";
import type { MapCountry } from "./world";

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** Countries and events, one click away from their page. */
export function SearchBox({
  countries,
  className = "",
}: {
  countries: MapCountry[];
  className?: string;
}) {
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ q: string; events: EventView[] }>({ q: "", events: [] });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const q = text.trim();

  useEffect(() => {
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/data/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then((events: EventView[]) => setFound({ q, events }))
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const wanted = plain(q);
  const places = wanted
    ? countries
        .filter((c) => plain(c.name).split(/[\s-]/).some((w) => w.startsWith(wanted)) || plain(c.name).startsWith(wanted))
        .sort((a, b) => b.events - a.events)
        .slice(0, 3)
    : [];
  const events = q.length >= 2 ? found.events : [];
  const options = [
    ...places.map((c) => ({
      key: c.code,
      title: c.name,
      detail: c.events ? plural(c.events, "upcoming event") : "No upcoming events yet",
      code: c.code as string | null,
      go: () => router.push(`/country/${c.code.toLowerCase()}`),
    })),
    ...events.map((e) => ({
      key: e.slug,
      title: e.title,
      detail: `${e.where}, ${e.dates}`,
      code: e.countryCode,
      go: () => router.push(`/event/${e.slug}`),
    })),
  ];
  const showList = open && q.length > 0 && (options.length > 0 || found.q === q);

  const choose = (index: number) => {
    setOpen(false);
    setActive(-1);
    const option = options[index];
    if (option) option.go();
    else if (q) router.push(`/explore?q=${encodeURIComponent(q)}`);
  };

  return (
    <search
      className={`on-white relative block text-left text-ink ${className}`}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <div className="flex flex-col gap-2 rounded-[34px] bg-white p-2 shadow-search has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ink lg:h-[68px] lg:flex-row lg:items-center lg:gap-3">
        <ScopeSwitch />
        <div className="relative flex min-w-0 flex-1 items-center gap-2.5 pl-3 lg:gap-3 lg:pl-0">
          <Search size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-soft" />
          {!text && (
            <span aria-hidden className="pointer-events-none absolute left-[42px] text-base text-faint lg:left-8">
              <span className="max-lg:hidden">Search an event, city or country</span>
              <span className="lg:hidden">Event, city or country</span>
            </span>
          )}
      <input
        role="combobox"
        aria-label="Search events and countries"
        aria-expanded={showList}
        aria-controls={id}
        aria-activedescendant={showList && active >= 0 ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        enterKeyHint="search"
        maxLength={100}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setOpen(true);
            setActive((a) => Math.max(-1, Math.min(options.length - 1, a + step)));
          } else if (e.key === "Enter") {
            choose(active);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        // 16px on phones: below that, iOS zooms the page in.
        className="h-11 min-w-0 flex-1 text-base outline-none"
      />
      {text && (
        <button
          type="button"
          aria-label="Clear the search"
          onClick={() => setText("")}
          className="-mx-1 grid size-9 shrink-0 place-items-center rounded-full hover:bg-hover"
        >
          <X size={20} strokeWidth={1.75} />
        </button>
      )}
          <ActionButton onClick={() => choose(active)}>Search</ActionButton>
        </div>
      </div>
      <div
        id={id}
        role="listbox"
        aria-label="Suggestions"
        hidden={!showList}
        className="absolute inset-x-0 z-30 max-h-[340px] overflow-y-auto rounded-panel bg-white p-2 shadow-panel top-full mt-2"
      >
        {options.map((option, i) => (
          <div
            key={option.key}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => choose(i)}
            onPointerMove={() => setActive(i)}
            className={`flex cursor-pointer items-center gap-3 rounded-[14px] px-3 py-2 ${i === active ? "bg-hover" : ""}`}
          >
            <Flag code={option.code} className="w-9" />
            <div className="min-w-0">
              <p className="truncate leading-snug font-semibold">{option.title}</p>
              <p className="truncate text-[13px] text-soft">{option.detail}</p>
            </div>
          </div>
        ))}
        {options.length === 0 && <p className="px-3 py-2 text-soft">Nothing found for “{q}”.</p>}
      </div>
    </search>
  );
}
