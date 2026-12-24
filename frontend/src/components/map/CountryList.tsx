"use client";

import { X } from "lucide-react";
import { useRef } from "react";
import type { MapCountry } from "./world";

/** The map as text, for those who cannot or do not want to use it. */
export function CountryList({
  countries,
  onPick,
}: {
  countries: MapCountry[];
  onPick: (code: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  const sorted = countries
    .filter((c) => c.events > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="py-1 underline underline-offset-4"
      >
        List of countries
      </button>
      <dialog
        ref={dialog}
        aria-label="List of countries"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-auto max-h-[85dvh] w-[720px] max-w-[calc(100vw-2rem)] rounded-xl bg-white shadow-panel backdrop:bg-ink/40"
      >
        <div className="p-6 text-[15px]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[26px] font-bold tracking-[-0.01em]">
              {sorted.length} countries
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={close}
              className="grid size-11 place-items-center rounded-lg hover:bg-hover"
            >
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>
          <ul className="gap-x-8 sm:columns-2">
            {sorted.map((c) => (
              <li key={c.code} className="break-inside-avoid">
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onPick(c.code);
                  }}
                  className="flex min-h-11 w-full items-center justify-between gap-4 text-left underline-offset-4 hover:underline"
                >
                  {c.name}
                  <span className="text-soft">{c.events}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
