"use client";

import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { Group } from "@/lib/filters";
import { ActionButton } from "./ui";

type Values = Record<string, string>;

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

function Dates({ values, set }: { values: Values; set: (part: Values) => void }) {
  const box = "h-11 w-full rounded-lg border border-line px-3 focus:border-ink outline-none";
  return (
    <div className="w-full space-y-3 p-2 md:w-64">
      <div className="flex gap-2">
        {[7, 30].map((days) => (
          <button
            key={days}
            type="button"
            onClick={() => set({ from: day(0), to: day(days) })}
            className="h-11 flex-1 rounded-lg border border-line font-medium hover:bg-hover"
          >
            Next {days} days
          </button>
        ))}
      </div>
      {(["from", "to"] as const).map((key) => (
        <label key={key} className="block font-medium">
          {key === "from" ? "From" : "To"}
          <input
            type="date"
            value={values[key] ?? ""}
            min={key === "to" ? values.from : undefined}
            onChange={(e) => set({ [key]: e.target.value })}
            className={box}
          />
        </label>
      ))}
    </div>
  );
}

function Options({
  group,
  value,
  onChange,
}: {
  group: Group;
  value: string;
  onChange: (value: string) => void;
}) {
  const name = useId();
  const chosen = value ? value.split(",") : [];
  const option = (v: string, label: string, checked: boolean, next: string) => (
    <label
      key={v}
      className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 hover:bg-hover"
    >
      <input
        type={group.multiple ? "checkbox" : "radio"}
        name={name}
        checked={checked}
        onChange={() => onChange(next)}
        className="size-4 accent-ink"
      />
      {label}
    </label>
  );
  return (
    <div className="max-h-80 overflow-y-auto md:min-w-52">
      {!group.multiple && option("", "Any", !value, "")}
      {group.options.map((o) => {
        const on = chosen.includes(o.value);
        const next = group.multiple
          ? (on ? chosen.filter((c) => c !== o.value) : [...chosen, o.value]).join(",")
          : o.value;
        return option(o.value, o.label, on, next);
      })}
    </div>
  );
}

function Dropdown({
  label,
  active,
  children,
}: {
  label: string;
  active: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  return (
    <div
      ref={root}
      className="relative"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={`flex h-11 items-center gap-2 rounded-lg border pr-3 pl-4 whitespace-nowrap hover:bg-hover ${active ? "border-ink font-bold" : "border-line font-medium"}`}
      >
        {label}
        <ChevronDown size={16} strokeWidth={1.75} aria-hidden />
      </button>
      {open && (
        <div
          id={id}
          className="absolute top-full left-0 z-30 mt-2 rounded-xl bg-white p-1.5 shadow-panel transition-opacity duration-150 ease-out starting:opacity-0"
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** The filters live in the address of the page: a filtered list can be shared. */
export function FilterBar({
  groups,
  values,
  placeholder,
}: {
  groups: Group[];
  values: Values;
  placeholder: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const panel = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(values.q ?? "");
  // The address may change without us, with the back button for example.
  const [known, setKnown] = useState(values.q ?? "");
  if (known !== (values.q ?? "")) {
    setKnown(values.q ?? "");
    setText(values.q ?? "");
  }

  const set = (part: Values) => {
    const next = Object.entries({ ...values, ...part }).filter(([, v]) => v);
    const query = new URLSearchParams(next).toString();
    router.push(query ? `${path}?${query}` : path, { scroll: false });
  };

  useEffect(() => {
    if (text.trim() === (values.q ?? "")) return;
    const timer = setTimeout(() => set({ q: text.trim() }), 400);
    return () => clearTimeout(timer);
  });

  const labelOf = (group: Group) => {
    const value = values[group.key];
    if (!value) return group.label;
    if (group.multiple) return `${group.label} (${value.split(",").length})`;
    return group.options.find((o) => o.value === value)?.label ?? group.label;
  };
  const dated = Boolean(values.from || values.to);
  const active = groups.filter((g) => values[g.key]).length + Number(dated);
  const clear = () => {
    setText("");
    router.push(path, { scroll: false });
  };

  return (
    <div className="mb-10 flex flex-wrap items-center gap-2 md:mb-14">
      <div className="contents max-md:hidden">
        {groups.map((group) => (
          <Dropdown key={group.key} label={labelOf(group)} active={Boolean(values[group.key])}>
            <Options
              group={group}
              value={values[group.key] ?? ""}
              onChange={(v) => set({ [group.key]: v })}
            />
          </Dropdown>
        ))}
        <Dropdown label={dated ? "Dates (1)" : "Dates"} active={dated}>
          <Dates values={values} set={set} />
        </Dropdown>
      </div>
      <ActionButton look="secondary" className="md:hidden" onClick={() => panel.current?.showModal()}>
        <SlidersHorizontal size={20} strokeWidth={1.75} aria-hidden />
        {active ? `Filters (${active})` : "Filters"}
      </ActionButton>
      {(active > 0 || values.q) && (
        <button
          type="button"
          onClick={clear}
          className="h-11 px-2 font-medium underline underline-offset-4"
        >
          Clear
        </button>
      )}
      <search className="relative w-full md:ml-auto md:w-72">
        <Search
          size={20}
          strokeWidth={1.75}
          aria-hidden
          className="pointer-events-none absolute top-3 left-3.5"
        />
        <input
          type="text"
          enterKeyHint="search"
          aria-label={placeholder}
          placeholder={placeholder}
          maxLength={100}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="h-11 w-full rounded-lg border border-line pr-11 pl-11 text-base outline-none placeholder:text-faint focus:border-ink md:text-[15px]"
        />
        {text && (
          <button
            type="button"
            aria-label="Clear the search"
            onClick={() => setText("")}
            className="absolute top-0 right-0 grid size-11 place-items-center"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        )}
      </search>
      <dialog
        ref={panel}
        aria-label="Filters"
        className="mt-auto mb-0 max-h-[88dvh] w-full max-w-none rounded-t-xl bg-white backdrop:bg-ink/40 md:hidden"
      >
        <div className="p-4 pb-24">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold">Filters</h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => panel.current?.close()}
              className="-mr-2 grid size-11 place-items-center"
            >
              <X size={24} strokeWidth={1.75} />
            </button>
          </div>
          {groups.map((group) => (
            <details key={group.key} open={Boolean(values[group.key])} className="border-b border-line">
              <summary className="flex min-h-12 cursor-pointer items-center justify-between font-medium">
                {labelOf(group)}
                <ChevronDown size={18} strokeWidth={1.75} aria-hidden />
              </summary>
              <div className="pb-3">
                <Options
                  group={group}
                  value={values[group.key] ?? ""}
                  onChange={(v) => set({ [group.key]: v })}
                />
              </div>
            </details>
          ))}
          <p className="pt-3 font-medium">Dates</p>
          <Dates values={values} set={set} />
        </div>
        <div className="fixed inset-x-0 bottom-0 bg-white p-4">
          <ActionButton className="w-full" onClick={() => panel.current?.close()}>
            Show the events
          </ActionButton>
        </div>
      </dialog>
    </div>
  );
}
