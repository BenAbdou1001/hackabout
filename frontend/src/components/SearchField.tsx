"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton } from "./ui";

/** Search of a list. It keeps the other filters of the address. */
export function SearchField({
  values,
  placeholder,
  className = "",
}: {
  values: Record<string, string>;
  placeholder: string;
  className?: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const q = values.q ?? "";
  const [text, setText] = useState(q);
  // The address may change without us, with the back button for example.
  const [known, setKnown] = useState(q);
  if (known !== q) {
    setKnown(q);
    setText(q);
  }
  const search = (value: string) => {
    const query = new URLSearchParams(values);
    query.delete("q");
    if (value) query.set("q", value);
    router.push(query.size ? `${path}?${query}` : path, { scroll: false });
  };
  return (
    <search className={`on-white block ${className}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          search(text.trim());
        }}
        className="flex h-14 items-center gap-3 rounded-full bg-white pr-1.5 pl-4 text-ink has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ink md:h-[58px] md:pr-2 md:pl-5"
      >
        <Search size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-soft" />
        <input
          type="text"
          enterKeyHint="search"
          aria-label={placeholder}
          placeholder={placeholder}
          maxLength={100}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="h-11 min-w-0 flex-1 text-base outline-none placeholder:text-faint"
        />
        {text && (
          <button
            type="button"
            aria-label="Clear the search"
            onClick={() => {
              setText("");
              if (q) search("");
            }}
            className="-mr-2 grid size-9 shrink-0 place-items-center rounded-full hover:bg-hover"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        )}
        <ActionButton type="submit">Search</ActionButton>
      </form>
    </search>
  );
}
