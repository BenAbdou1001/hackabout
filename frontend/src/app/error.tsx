"use client";

import { ActionButton, Band } from "@/components/ui";

/** Shown when the API does not answer. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="content">
      <Band className="flex min-h-svh flex-col items-center justify-center py-16 text-center">
        <h1 className="font-display text-page lg:text-hero">The events did not load</h1>
        <p className="mt-5 mb-8 max-w-[52ch] text-base md:text-[19px] md:leading-7">
          Our server is not answering. Try again in a moment.
        </p>
        <ActionButton look="secondary" onClick={reset}>
          Try again
        </ActionButton>
      </Band>
    </main>
  );
}
