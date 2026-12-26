import Link from "next/link";
import type { Place } from "@/lib/cities";
import { drawWindow, locate, viewOf } from "@/lib/geo";
import type { CountryWithCount } from "@/lib/types";

const WIDTH = 1440;
/** Drawn beyond the frame: on a narrow screen the country moves to the middle. */
const SPARE = 500;

const LOOKS = {
  pale: { own: "#ffffff", land: "#d3def3", seam: "var(--color-pale)" },
  blue: { own: "#ffffff", land: "rgb(255 255 255 / 0.2)", seam: "transparent" },
};

/** A country among its neighbors, on the right of the top of a page. */
export function CountryMap({
  code,
  countries,
  look,
  height,
  at,
  room,
  city,
}: {
  code: string;
  countries: CountryWithCount[];
  look: keyof typeof LOOKS;
  height: number;
  /** Center of the country in a frame 1440px wide. */
  at: { x: number; y: number };
  room: { width: number; height: number };
  /** Marked with a pin. */
  city?: Place | null;
}) {
  const centered = viewOf(code, room.width, room.height, 1);
  if (!centered) return null;
  // Tiny countries stay visible, without zooming so much that their outline turns to blocks.
  const zoom = centered.zoom >= 900 ? 420 : Math.min(centered.zoom, 300);
  const view = { ...centered, ...at, zoom };
  const shapes = drawWindow(view, WIDTH + SPARE, height, 0.7);
  const names = new Map(countries.map((c) => [c.code, c.name]));
  const { own, land, seam } = LOOKS[look];
  const pin = city && locate(view, city.lon, city.lat);
  return (
    <div className={`${look === "blue" ? "max-lg:mt-14 max-lg:mask-[linear-gradient(transparent,black_20%,black_80%,transparent)]" : ""} relative h-[260px] overflow-hidden md:h-[340px] lg:absolute lg:inset-0 lg:h-auto lg:mask-[linear-gradient(to_right,transparent_36%,black_50%)]`}>
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        preserveAspectRatio="xMidYMid slice"
        style={{ "--at": `${(at.x / WIDTH) * -100}%` } as React.CSSProperties}
        className="absolute inset-y-0 h-full overflow-visible max-lg:left-1/2 max-lg:w-auto max-lg:max-w-none max-lg:translate-x-(--at) lg:w-full"
        width={WIDTH}
        height={height}
      >
        <g stroke={seam} strokeWidth={look === "pale" ? 4 : 2} strokeLinejoin="round">
          {shapes.map((s) => {
            const shape = <path key={s.code} d={s.d} fill={s.code === code ? own : land} />;
            const name = names.get(s.code);
            return name && s.code !== code ? (
              <Link
                key={s.code}
                href={`/country/${s.code.toLowerCase()}`}
                prefetch={false}
                aria-label={name}
                className="transition-opacity duration-150 hover:opacity-75"
              >
                <title>{name}</title>
                {shape}
              </Link>
            ) : (
              shape
            );
          })}
        </g>
        {pin && (
          <circle cx={pin[0]} cy={pin[1]} r={10} fill="var(--color-blue)" stroke="#fff" strokeWidth={3} className="drop-shadow-md" />
        )}
      </svg>
    </div>
  );
}
