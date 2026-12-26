"use client";

import { useEffect, useId, useState } from "react";
import { Flag } from "./Flag";

type City = { key: string; name: string; code: string; country: string };

export function CityPicker({ onPick }: { onPick: (key: string) => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ q: string; cities: City[] }>({ q: "", cities: [] });
  const q = text.trim();

  useEffect(() => {
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/data/cities?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then((cities: City[]) => setFound({ q, cities }))
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const cities = q.length >= 2 ? found.cities : [];
  return (
    <div className="w-full p-2 md:w-72">
      <label htmlFor={id} className="mb-2 block font-medium">
        City
      </label>
      <input
        id={id}
        type="text"
        autoFocus
        autoComplete="off"
        maxLength={60}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (cities[0]) onPick(cities[0].key);
        }}
        className="h-11 w-full rounded-[14px] border border-field px-3.5 text-base outline-none focus:border-ink"
      />
      <ul className="mt-2" aria-live="polite">
        {cities.map((city, i) => (
          <li key={`${city.key}-${i}`}>
            <button
              type="button"
              onClick={() => onPick(city.key)}
              className="flex min-h-11 w-full items-center gap-3 rounded-[14px] px-2.5 text-left hover:bg-hover"
            >
              <Flag code={city.code} className="w-[22px]" />
              <span className="min-w-0 truncate">
                {city.name} <span className="text-faint">{city.country}</span>
              </span>
            </button>
          </li>
        ))}
        {q.length >= 2 && found.q === q && cities.length === 0 && (
          <li className="px-2.5 py-2 text-soft">No city with this name</li>
        )}
      </ul>
    </div>
  );
}
