"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { Flag } from "../Flag";
import type { MapCountry } from "./world";

/** The map as text, for those who cannot or do not want to use it. */
export function CountryList({ countries }: { countries: MapCountry[] }) {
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
        className="py-2 font-medium text-blue underline-offset-4 hover:underline"
      >
        List of countries
      </button>
      <dialog
        ref={dialog}
        aria-label="List of countries"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-auto max-h-[85dvh] w-[720px] max-w-[calc(100vw-2rem)] rounded-panel bg-white shadow-panel backdrop:bg-ink/40"
      >
        <div className="p-6 text-[15px]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-part-s">
              {sorted.length} countries
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={close}
              className="grid size-11 place-items-center rounded-full hover:bg-hover"
            >
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>
          <ul className="gap-x-8 sm:columns-2">
            {sorted.map((c) => (
              <li key={c.code} className="break-inside-avoid">
                <Link
                  href={`/country/${c.code.toLowerCase()}`}
                  prefetch={false}
                  className="flex min-h-11 items-center gap-3 underline-offset-4 hover:underline"
                >
                  <Flag code={c.code} className="w-7" />
                  {c.name}
                  <span className="ml-auto text-soft">{c.events}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
