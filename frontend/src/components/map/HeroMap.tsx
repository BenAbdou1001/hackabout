import Link from "next/link";
import type { Place } from "@/lib/cities";
import { contains, drawWindow, labelSpot, viewOf } from "@/lib/geo";
import { labelColor, tone } from "@/lib/tones";
import type { CountryWithCount } from "@/lib/types";

const WIDTH = 1440;
const HEIGHT = 720;
const RISE = 16;
const GROW = 1.06;

/** The real map around a country, on the right half of the header of a page. */
export function HeroMap({
  code,
  countries,
  lifted = true,
  city,
  at = 0.67,
}: {
  code: string | null;
  countries: CountryWithCount[];
  lifted?: boolean;
  /** Marked with a pin. */
  city?: Place | null;
  /** Position of the country across the map, from 0 to 1. */
  at?: number;
}) {
  const centered = viewOf(code ?? "", WIDTH * 0.7, HEIGHT, 0.62);
  if (!centered || !code) {
    return (
      <div className="relative overflow-hidden lg:absolute lg:inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize */}
        <img
          src="/map/world/flat"
          alt=""
          width={1344}
          height={686}
          className="block w-full lg:absolute lg:top-1/2 lg:right-0 lg:w-[64%] lg:-translate-y-1/2"
        />
      </div>
    );
  }
  // Tiny countries stay visible, without zooming so much that their outline turns to blocks.
  const zoom = centered.zoom >= 900 ? 420 : Math.min(centered.zoom, 300);
  const view = { ...centered, zoom, x: WIDTH * at, y: HEIGHT * 0.54 };
  const shapes = drawWindow(view, WIDTH, HEIGHT, 0.8);
  const known = new Map(countries.map((c) => [c.code, c]));
  const picked = shapes.find((s) => s.code === code);
  const labels = shapes.flatMap((s) => {
    const country = known.get(s.code);
    const spot = labelSpot(s.main);
    const own = s.code === code;
    if (!country || !spot || (own && city)) return [];
    // Under the title, or cut by the edge: no label.
    const clear = own || (spot.x > WIDTH * 0.5 && spot.x < WIDTH - 40);
    if (!clear || spot.y < 40 || spot.y > HEIGHT - 40) return [];
    if (spot.room < country.name.length * 7.4 || spot.room < 56) return [];
    // Covered by the lifted country, which is a little larger than its place.
    const half = country.name.length * 4 + 10;
    const covered = [-half, 0, half].some((dx) => picked && contains(picked.main, spot.x + dx, spot.y));
    if (!own && covered) return [];
    return [{ ...spot, own, country }];
  });
  const box = picked && {
    x: (Math.min(...picked.main.map((p) => p[0])) + Math.max(...picked.main.map((p) => p[0]))) / 2,
    y: (Math.min(...picked.main.map((p) => p[1])) + Math.max(...picked.main.map((p) => p[1]))) / 2,
  };
  // The map fades under the title, but never on the country itself.
  const left = picked ? Math.min(...picked.main.map((p) => p[0])) / WIDTH : 0.5;
  const edge = Math.min(0.5, Math.max(0.38, left - 0.02));
  const spot = city && {
    x: view.x + (city.lon - view.lon) * Math.cos((view.lat * Math.PI) / 180) * view.zoom,
    y: view.y - (city.lat - view.lat) * view.zoom,
  };
  // The pin follows its country when it rises.
  const pin =
    spot && box && lifted
      ? { x: box.x + (spot.x - box.x) * GROW, y: box.y + (spot.y - box.y) * GROW - RISE }
      : spot;
  const pinVisible = pin && pin.x > 0 && pin.x < WIDTH && pin.y > 0 && pin.y < HEIGHT;
  const land = shapes.map((s) => s.d).join("");

  return (
    <div
      style={{ "--at": `${-at * 100}%`, "--clear": `${edge * 100}%` } as React.CSSProperties}
      className="relative h-[340px] overflow-hidden md:h-[440px] lg:absolute lg:inset-0 lg:h-auto lg:mask-[linear-gradient(to_right,transparent_calc(var(--clear)-26%),black_var(--clear))]"
    >
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full max-[456px]:left-1/2 max-[456px]:w-[720px] max-[456px]:translate-x-(--at)"
      >
        <path d={land} transform="translate(0 3)" fill="#0a1410" fillOpacity={0.16} />
        <g stroke="var(--color-seam)" strokeWidth={1.5} strokeLinejoin="round">
          {shapes.map((s) => {
            const country = known.get(s.code);
            const events = country?.upcoming_events ?? 0;
            const slot = s.code === code && lifted;
            const shape = <path key={s.code} d={s.d} fill={slot ? "var(--color-seam)" : tone(events)} />;
            return country && s.code !== code ? (
              <Link
                key={s.code}
                href={`/country/${s.code.toLowerCase()}`}
                prefetch={false}
                aria-label={country.name}
                className="transition-opacity duration-150 hover:opacity-80"
              >
                {shape}
              </Link>
            ) : (
              shape
            );
          })}
        </g>
        {picked && lifted && (
          <path
            d={picked.d}
            className="piece piece-up piece-late"
            style={
              {
                "--tone": tone(known.get(code)?.upcoming_events ?? 0),
                "--rise": `${-RISE}px`,
                "--grow": GROW,
                "--drop": "18px",
                "--blur": "14px",
              } as React.CSSProperties
            }
          />
        )}
        <g textAnchor="middle" className="pointer-events-none max-md:hidden">
          {labels.map(({ x, y, own, country }) => (
            <text
              key={country.code}
              x={x}
              y={own ? y - RISE - 2 : y - 2}
              fontSize={own ? 16 : 13}
              fontWeight={600}
              fill={own && lifted ? "#fff" : labelColor(country.upcoming_events)}
            >
              {country.name}
              <tspan x={x} dy="1.25em" fontWeight={400}>
                {country.upcoming_events}
              </tspan>
            </text>
          ))}
        </g>
        {city && pinVisible && (
          <g className="pointer-events-none">
            <g transform={`translate(${pin.x - 14} ${pin.y - 35})`}>
              <path
                d="M14 35C14 35 26 22.5 26 13.5A12 12 0 0 0 2 13.5C2 22.5 14 35 14 35Z"
                fill="#0a0a0a"
                stroke="#fff"
                strokeWidth={1.5}
              />
              <circle cx={14} cy={13.5} r={4.5} fill="#fff" />
            </g>
            <text
              x={pin.x}
              y={pin.y + 18}
              textAnchor="middle"
              fontSize={16}
              fontWeight={600}
              fill={lifted ? "#fff" : "#0a0a0a"}
              stroke={lifted ? "var(--color-picked)" : "var(--color-sea)"}
              strokeWidth={4}
              strokeLinejoin="round"
              paintOrder="stroke"
            >
              {city.name}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
