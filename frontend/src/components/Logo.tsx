import Link from "next/link";
import { SITE_NAME } from "@/lib/brand";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`flex items-center gap-2.5 rounded-full ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize */}
      <img src="/brand/mark.svg" alt="" width={28} height={28} />
      <span className="relative top-0.5 font-display text-[25px] leading-[30px] font-medium tracking-[-0.03em] text-ink">
        {SITE_NAME}
      </span>
    </Link>
  );
}
