/** Flag of a country. Without a country, the flag of the whole planet: ours. */
export function Flag({ code, className = "" }: { code: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={`relative block aspect-4/3 shrink-0 overflow-hidden rounded-[8%/11%] bg-hover after:absolute after:inset-0 after:rounded-[inherit] after:inset-ring after:inset-ring-ink/12 ${className}`}
    >
      {code ? (
        // eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize
        <img
          src={`/flags/${code.toLowerCase()}.svg`}
          alt=""
          width={104}
          height={78}
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <PlanetFlag />
      )}
    </span>
  );
}

/** A white globe on black, with the one red dot of HackGlobe on it. */
function PlanetFlag() {
  return (
    <svg viewBox="0 0 104 78" className="size-full">
      <path d="M0 0h104v78H0z" fill="#0a0a0a" />
      <g fill="none" stroke="#fff" strokeWidth={2.5}>
        <circle cx={52} cy={39} r={25} />
        <ellipse cx={52} cy={39} rx={11} ry={25} />
        <path d="M27 39h50M31 26.5h42M31 51.5h42" />
      </g>
      <circle cx={63} cy={26.5} r={6} fill="#d92b1a" stroke="#0a0a0a" strokeWidth={2.5} />
    </svg>
  );
}
