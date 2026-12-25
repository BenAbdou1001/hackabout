"use client";

import { useId } from "react";

const BOX =
  "w-full rounded-lg border bg-white px-3.5 text-base transition-colors duration-150 outline-none placeholder:text-faint focus:border-ink md:text-[15px]";

type Shared = { label: string; error?: string; hint?: string; className?: string };

function Frame({
  id,
  label,
  error,
  hint,
  required,
  className = "",
  children,
}: Shared & { id: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
        {!required && <span className="font-normal text-soft"> (optional)</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-note`} className="mt-1.5 text-[13px] leading-normal text-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-note`} className="mt-1.5 text-[13px] leading-normal font-medium">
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
const border = (error?: string) => (error ? "border-2 border-ink" : "border-line");

export function TextField({
  label,
  error,
  hint,
  className,
  ...input
}: Shared & Omit<React.ComponentProps<"input">, "className">) {
  const id = useId();
  return (
    <Frame {...{ id, label, error, hint, className }} required={input.required}>
      <input {...input} {...state(id, error, hint)} className={`${BOX} ${border(error)} h-11`} />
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
    <Frame {...{ id, label, error, hint, className }} required={input.required}>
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
    <Frame {...{ id, label, error, hint, className }} required={input.required}>
      <select {...input} {...state(id, error, hint)} className={`${BOX} ${border(error)} h-11`}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Frame>
  );
}

/** Result of an action, read out by screen readers. */
export function Message({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className={children ? "rounded-lg bg-sea px-4 py-3 font-medium" : "sr-only"}>
      {children}
    </p>
  );
}
