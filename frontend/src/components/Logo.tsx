import Link from "next/link";
import { SITE_NAME } from "@/lib/brand";

/** The ribbed globe and the name. The globe turns once under the pointer. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`logo flex min-h-11 items-center gap-2.5 font-display text-2xl font-bold tracking-[-0.01em] ${className}`}
    >
      <span aria-hidden className="relative size-10 shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
        <img src="/brand/mark.webp" alt="" width={40} height={40} className="logo-mark size-10" />
        <span className="logo-spin absolute inset-0" />
      </span>
      {SITE_NAME}
    </Link>
  );
}
