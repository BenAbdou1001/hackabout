import Link from "next/link";

const BASE =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 font-medium whitespace-nowrap transition duration-150 active:scale-[0.98]";

const STYLES = {
  primary: "bg-blue text-white hover:bg-blue-hover",
  dark: "bg-ink text-white hover:bg-ink-hover",
  secondary: "h-[46px] border border-line bg-white text-ink hover:bg-hover",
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
  return <div className={`mx-auto w-full max-w-[1440px] px-5 md:px-8 xl:px-12 ${className}`}>{children}</div>;
}

/** Blue top of a page, under the floating menu. */
export function Band({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className="on-blue bg-dots text-white">
      <Column className={className}>{children}</Column>
    </div>
  );
}

/** Title of a part of a page, with an optional link on the right. */
export function PartTitle({
  link,
  children,
}: {
  link?: { href: string; name: string };
  children: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 md:mb-7">
      <h2 className="font-display text-part-s break-words md:text-part">{children}</h2>
      {link && (
        <Link href={link.href} className={`${TEXT_LINK} py-2`}>
          {link.name}
        </Link>
      )}
    </div>
  );
}

export const TEXT_LINK = "font-medium text-blue underline-offset-4 hover:underline";

export function pageTitleSize(text: string): string {
  if (text.length <= 14) return "text-page lg:text-hero";
  if (text.length <= 34) return "text-page-s md:text-page lg:text-hero";
  return text.length <= 80 ? "text-page-s lg:text-page" : "text-part-s lg:text-part";
}
