"use client";

/** Shown when the API does not answer. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="content" className="mx-auto w-full max-w-[1440px] px-4 py-24 md:px-6 md:py-40 xl:px-12">
      <h1 className="font-display text-[40px] leading-[1.05] font-bold tracking-[-0.02em] md:text-[72px]">
        The events did not load
      </h1>
      <p className="mt-4 max-w-[60ch] text-lg text-soft">
        Our server is not answering. Try again in a moment.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-8 h-11 rounded-lg bg-ink px-5 font-medium text-white transition duration-150 hover:bg-ink-hover active:scale-[0.98]"
      >
        Try again
      </button>
    </main>
  );
}
