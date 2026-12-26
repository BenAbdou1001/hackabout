"use client";

import { ChevronDown } from "lucide-react";
import { useId } from "react";

const BOX =
  "w-full rounded-[14px] border bg-white px-4 text-base transition-colors duration-150 outline-none placeholder:text-faint focus:border-blue focus:ring-1 focus:ring-blue";

type Shared = { label: string; error?: string; hint?: string; className?: string };

function Frame({
  id,
  label,
  error,
  hint,
  className = "",
  children,
}: Shared & { id: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block font-medium">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-note`} className="mt-1.5 text-sm text-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-note`} className="mt-1.5 text-sm font-medium text-alert">
          {error}
        </p>
      )}
    </div>
  );
}

const state = (id: string, error?: string, hint?: string) => ({
  id,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error || hint ? `${id}-note` : undefined,
});
const border = (error?: string) => (error ? "border-alert ring-1 ring-alert" : "border-field");

export function TextField({
  label,
  error,
  hint,
  className,
  ...input
}: Shared & Omit<React.ComponentProps<"input">, "className">) {
  const id = useId();
  return (
    <Frame {...{ id, label, error, hint, className }}>
      <input {...input} {...state(id, error, hint)} className={`${BOX} ${border(error)} h-[52px]`} />
    </Frame>
  );
}

export function TextArea({
  label,
  error,
  hint,
  className,
  rows = 5,
  ...input
}: Shared & Omit<React.ComponentProps<"textarea">, "className">) {
  const id = useId();
  return (
    <Frame {...{ id, label, error, hint, className }}>
      <textarea
        rows={rows}
        {...input}
        {...state(id, error, hint)}
        className={`${BOX} ${border(error)} py-2.5`}
      />
    </Frame>
  );
}

export function Select({
  label,
  error,
  hint,
  className,
  options,
  empty,
  ...input
}: Shared &
  Omit<React.ComponentProps<"select">, "className"> & {
    options: { value: string; label: string }[];
    /** Text of the empty choice; none when missing. */
    empty?: string;
  }) {
  const id = useId();
  return (
    <Frame {...{ id, label, error, hint, className }}>
      <div className="relative">
      <select
        {...input}
        {...state(id, error, hint)}
        className={`${BOX} ${border(error)} h-[52px] cursor-pointer appearance-none pr-11`}
      >
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={16}
        strokeWidth={2}
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-[18px] -translate-y-1/2"
      />
      </div>
    </Frame>
  );
}

/** Result of an action, read out by screen readers. */
export function Message({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className={children ? "rounded-[14px] bg-pale px-4 py-3 font-medium" : "sr-only"}>
      {children}
    </p>
  );
}
