/** Flag of a country. Without a country, our own mark. */
export function Flag({ code, className = "" }: { code: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={`relative block aspect-4/3 shrink-0 overflow-hidden rounded-[11.5%/15.4%] bg-blue after:absolute after:inset-0 after:rounded-[inherit] after:inset-ring after:inset-ring-ink/12 ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize */}
      <img
        src={code ? `/flags/${code.toLowerCase()}.svg` : "/brand/mark.svg"}
        alt=""
        width={104}
        height={78}
        loading="lazy"
        className={`size-full ${code ? "object-cover" : "object-contain"}`}
      />
    </span>
  );
}
