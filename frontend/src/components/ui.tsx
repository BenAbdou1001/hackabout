import Link from "next/link";

const BASE =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-5 font-medium transition duration-150 active:scale-[0.98]";

const STYLES = {
  primary: "bg-ink text-white hover:bg-ink-hover",
  secondary: "border border-ink bg-white text-ink hover:bg-hover",
  inverse: "bg-white text-ink hover:bg-hover",
};

export function Button({
  href,
  look = "primary",
  className = "",
  label,
  children,
}: {
  href: string;
  look?: keyof typeof STYLES;
  className?: string;
  /** Full name for screen readers, when the text alone is ambiguous. */
  label?: string;
  children: React.ReactNode;
}) {
  const classes = `${BASE} ${STYLES[look]} ${className}`;
  return href.startsWith("http") ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={classes} aria-label={label}>
      {children}
    </a>
  ) : (
    <Link href={href} className={classes} aria-label={label}>
      {children}
    </Link>
  );
}

/** Same look, for an action instead of an address. */
export function ActionButton({
  look = "primary",
  className = "",
  busy = false,
  ...button
}: React.ComponentProps<"button"> & { look?: keyof typeof STYLES; busy?: boolean }) {
  return (
    <button
      type="button"
      {...button}
      disabled={busy || button.disabled}
      aria-busy={busy || undefined}
      className={`${BASE} ${STYLES[look]} disabled:cursor-default disabled:opacity-60 ${className}`}
    />
  );
}

/** Content column: 1344px wide at most, with the side margins of the design. */
export function Column({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`mx-auto w-full max-w-[1440px] px-4 md:px-6 xl:px-12 ${className}`}>{children}</div>
  );
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="font-display text-[40px] leading-[1.02] font-bold tracking-[-0.02em] break-words md:text-[72px]">
      {children}
    </h1>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-8 font-display text-[34px] leading-[1.1] font-bold tracking-[-0.02em] md:mb-10 md:text-[48px]">
      {children}
    </h2>
  );
}
