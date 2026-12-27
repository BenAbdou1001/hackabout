"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { plural } from "@/lib/format";
import {
  aimAt,
  between,
  centerFor,
  drawLand,
  drawLines,
  landBeside,
  LANDS,
  landTone,
  RADIUS,
  spotOn,
  START,
  turned,
  type Center,
  type Land,
} from "@/lib/globe";
import { CountryChip } from "./CountryChip";
import { CountryPanel } from "./map/CountryPanel";
import type { MapCountry } from "./map/world";

const FLIGHT = 700;
const PANEL = { width: 300, height: 318, gap: 28 };
/** Named first when there is room, then the ones with the most events. */
const FIRST = ["DZ", "DE", "IN"];
const byCode = new Map(LANDS.map((land) => [land.code, land]));

/** In pixels: the globe, and the part of it that shows. */
type Box = { width: number; left: number; origin: number; shown: number; from: number; to: number };
type Chip = MapCountry & { x: number; y: number; left: boolean };

/** Every country, flat. While the globe turns the outlines are changed directly, without React. */
const Countries = memo(function Countries({
  center,
  events,
}: {
  center: Center;
  events: ReadonlyMap<string, number>;
}) {
  return LANDS.map((land) => (
    <path
      key={land.code}
      data-code={land.code}
      d={drawLand(center, land)}
      fill={landTone(events.get(land.code) ?? 0)}
    />
  ));
});

/**
 * The globe, with its real countries. It turns under the finger, and the pressed country
 * rises with its next events. `still` is the same picture, for decoration.
 */
export function Globe({
  countries,
  still = false,
  start = START,
  covered = [0, 0],
  className = "",
}: {
  countries: MapCountry[];
  still?: boolean;
  start?: Center;
  /** Pixels at the top that something else covers, on phones then on wide screens. */
  covered?: [phone: number, wide: number];
  className?: string;
}) {
  const events = useMemo(() => new Map(countries.map((c) => [c.code, c.events])), [countries]);
  const known = useMemo(() => new Map(countries.map((c) => [c.code, c])), [countries]);
  const withEvents = useMemo(() => LANDS.filter((l) => events.get(l.code)), [events]);

  const ball = useRef<HTMLDivElement>(null);
  const layer = useRef<SVGGElement>(null);
  const lines = useRef<SVGPathElement>(null);
  const live = useRef<Center>(start);
  const paint = useRef(0);
  const flight = useRef(0);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const [center, setCenter] = useState<Center>(start);
  const [moving, setMoving] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [byKeyboard, setByKeyboard] = useState(false);
  const lifted = picked ?? active;
  const [last, setLast] = useState<{ lifted: string | null; leaving: string | null }>({
    lifted: null,
    leaving: null,
  });
  // Remember the previous country while it goes back to its place.
  if (last.lifted !== lifted) setLast({ lifted, leaving: last.lifted });

  const turnTo = useCallback((next: Center) => {
    live.current = next;
    paint.current ||= requestAnimationFrame(() => {
      paint.current = 0;
      const now = live.current;
      lines.current?.setAttribute("d", drawLines(now));
      layer.current?.querySelectorAll<SVGPathElement>("[data-code], [data-lifted]").forEach((path) => {
        const land = byCode.get(path.dataset.code ?? path.dataset.lifted ?? "");
        if (land) path.setAttribute("d", drawLand(now, land));
      });
    });
  }, []);

  const settle = useCallback(() => {
    setCenter(live.current);
    setMoving(false);
  }, []);

  const fly = useCallback(
    (to: Center) => {
      cancelAnimationFrame(flight.current);
      const from = live.current;
      setMoving(true);
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const begin = performance.now();
      const step = (now: number) => {
        const t = calm ? 1 : Math.min(1, Math.max(0, now - begin) / FLIGHT);
        turnTo(between(from, to, t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2));
        if (t < 1) flight.current = requestAnimationFrame(step);
        else settle();
      };
      flight.current = requestAnimationFrame(step);
    },
    [settle, turnTo],
  );

  useEffect(() => {
    const element = ball.current;
    if (!element || still) return;
    const observer = new ResizeObserver(() => {
      const parent = element.parentElement!.getBoundingClientRect();
      const frame = element.closest("[data-frame]")!.getBoundingClientRect();
      setBox({
        width: element.offsetWidth,
        // The entrance animation moves the globe up, never sideways.
        left: element.getBoundingClientRect().left,
        origin: parent.left,
        // What shows before scrolling, so that the panel fits on a low screen.
        shown: Math.min(
          element.offsetWidth,
          frame.bottom - parent.top - element.offsetTop,
          Math.max(480, window.innerHeight - window.scrollY - parent.top - element.offsetTop),
        ),
        from: frame.left,
        to: frame.right,
      });
    });
    observer.observe(element);
    observer.observe(document.documentElement);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(flight.current);
      cancelAnimationFrame(paint.current);
      paint.current = 0;
    };
  }, [still]);

  const scale = (box?.width ?? 2 * RADIUS) / (2 * RADIUS);
  const phone = (box?.to ?? 1440) < 768;
  const clear = covered[(box?.to ?? 1440) < 1024 ? 0 : 1];
  /** Where a country goes when it is chosen, in radii: the middle of what shows, or a bit to the left. */
  const goal = (beside: number): [number, number] => {
    if (!box) return [0, 0];
    const x = (box.from + box.to) / 2 - beside - box.left;
    // On a phone the panel takes the bottom of the screen: stay right under what covers the top.
    const y = phone ? clear + 66 : (clear + box.shown) / 2;
    return [(2 * x) / box.width - 1, 1 - (2 * y) / box.width];
  };

  /** Brings the country where there is room for its panel. */
  const pick = (code: string | null) => {
    setActive(null);
    setPicked(code);
    const land = code && byCode.get(code);
    if (!land || !box) return;
    fly(centerFor(land, ...goal(phone ? 0 : (PANEL.width + PANEL.gap) / 2)));
  };

  const aimed = (e: React.MouseEvent): string | null => {
    const under = (e.target as Element).closest("[data-code]")?.getAttribute("data-code") ?? null;
    const rect = ball.current!.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale - RADIUS;
    const y = (e.clientY - rect.top) / scale - RADIUS;
    return aimAt(live.current, events, x, y, (phone ? 22 : 14) / scale, under);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const from = drag.current;
    if (!from) {
      if (e.pointerType === "mouse" && !moving && !picked) {
        setByKeyboard(false);
        setActive(aimed(e));
      }
      return;
    }
    if (from.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
    if (!from.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      cancelAnimationFrame(flight.current);
      setMoving(true);
      setActive(null);
      setPicked(null);
      // Only now: capturing earlier would steal the press from the country.
      ball.current?.setPointerCapture(e.pointerId);
    }
    drag.current = { ...from, x: e.clientX, y: e.clientY, moved: true };
    const degrees = 180 / Math.PI / (RADIUS * scale);
    turnTo(turned(live.current, -dx * degrees, e.pointerType === "mouse" ? dy * degrees : 0));
  };

  const pressed = useRef(true);
  const onPointerEnd = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    pressed.current = !drag.current.moved;
    if (drag.current.moved) settle();
    drag.current = null;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const from = byCode.get(picked ?? active ?? "");
      const next = from ? landBeside(from, e.key, withEvents) : byCode.get("DZ");
      if (!next || !box) return;
      setByKeyboard(true);
      setPicked(null);
      setActive(next.code);
      fly(centerFor(next, ...goal(0)));
    } else if ((e.key === "Enter" || e.key === " ") && active) {
      e.preventDefault();
      pick(active);
    }
  };

  const chips = useMemo(
    () => (box && !still ? placeChips(center, countries, box, clear) : []),
    [box, center, clear, countries, still],
  );

  const drawing = (
    <svg
      viewBox={`${-RADIUS} ${-RADIUS} ${2 * RADIUS} ${2 * RADIUS}`}
      aria-hidden
      className="block size-full overflow-visible rounded-full bg-[radial-gradient(circle_at_50%_22%,#fff_45%,#eef3ff_82%,#d5e0fb)]"
    >
      <path ref={lines} d={drawLines(center)} fill="none" stroke="#2457f5" strokeOpacity={0.07} />
      <g ref={layer} stroke="#fff" strokeWidth={1} strokeLinejoin="round">
        <Countries center={center} events={events} />
        {last.leaving && last.leaving !== lifted && (
          <Lifted
            key={`down-${last.leaving}`}
            land={byCode.get(last.leaving)}
            center={center}
            events={events.get(last.leaving) ?? 0}
            onDown={() => setLast((l) => ({ ...l, leaving: null }))}
          />
        )}
        {lifted && (
          <Lifted
            key={`up-${lifted}`}
            land={byCode.get(lifted)}
            center={center}
            events={events.get(lifted) ?? 0}
          />
        )}
      </g>
    </svg>
  );
  if (still) return <div className={`aspect-square rounded-full ${className}`}>{drawing}</div>;

  const nameOf = (code: string): MapCountry =>
    known.get(code) ?? { code, name: code, events: 0 };
  const tip = active && !moving && !picked ? byCode.get(active) : undefined;
  const at = tip && spotOn(center, tip);
  const open = picked ? nameOf(picked) : null;
  const top = box ? (clear + box.shown - PANEL.height) / 2 : 0;
  const half = Math.min(byCode.get(picked ?? "")?.size ?? 0, 26) * 5 * scale;
  return (
    <>
      <div
        ref={ball}
        tabIndex={0}
        role="application"
        aria-label="Globe. Use the arrow keys to move between countries, Enter to see the next events of one."
        onKeyDown={onKeyDown}
        onBlur={() => byKeyboard && setActive(null)}
        onPointerDown={(e) => {
          if (e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse" && !byKeyboard) setActive(null);
          if (!drag.current?.moved) onPointerEnd(e);
        }}
        onClick={(e) => {
          if (!pressed.current) return; // end of a turn, not a press
          const code = aimed(e);
          pick(code === picked ? null : code);
        }}
        className={`aspect-square touch-pan-y rounded-full select-none focus:outline-none focus-visible:ring-4 focus-visible:ring-ink ${moving ? "cursor-grabbing" : active ? "cursor-pointer" : "cursor-grab"} ${className}`}
      >
        {drawing}
        <div
          className={`transition-opacity duration-200 ${moving || picked ? "pointer-events-none opacity-0" : ""}`}
        >
          {chips.map(({ x, y, left, ...country }, i) => (
            <div
              key={country.code}
              className={`absolute flex h-0 w-0 items-center ${left ? "justify-end" : ""} ${active ? "pointer-events-none" : ""}`}
              style={{ left: `${50 + (50 * x) / RADIUS}%`, top: `${50 + (50 * y) / RADIUS}%` }}
            >
              <button
                type="button"
                tabIndex={-1}
                aria-label={`${country.name}, ${plural(country.events, "event")}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (pressed.current) pick(country.code);
                }}
                className={`pop flex shrink-0 items-center gap-2 transition-opacity duration-150 ${left ? "-mr-[5px] flex-row-reverse" : "-ml-[5px]"} ${active === country.code ? "opacity-0" : ""}`}
                style={{ "--turn": i } as React.CSSProperties}
              >
                <span className="size-2.5 shrink-0 rounded-full bg-white ring-3 ring-ink" />
                <CountryChip
                  code={country.code}
                  name={country.name}
                  detail={country.events.toLocaleString("en-GB")}
                />
              </button>
            </div>
          ))}
        </div>
        {tip && at && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full pb-3"
            style={{
              left: `${50 + (50 * at.x) / RADIUS}%`,
              top: `calc(${50 + (50 * at.y) / RADIUS}% - ${10 + Math.min(tip.size, 14) * 6 * scale}px)`,
            }}
          >
            <CountryChip
              code={tip.code}
              name={nameOf(tip.code).name}
              detail={events.get(tip.code) ? plural(events.get(tip.code)!, "event") : "No events yet"}
            />
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {byKeyboard && active && `${nameOf(active).name}, ${plural(events.get(active) ?? 0, "upcoming event")}`}
      </p>
      {open && box && (
        <div
          className="on-white text-left text-ink"
          onKeyDown={(e) => e.key === "Escape" && setPicked(null)}
        >
          <CountryPanel
            key={open.code}
            country={open}
            position={{
              left:
                Math.min(
                  (box.from + box.to - PANEL.width - PANEL.gap) / 2 + half + PANEL.gap,
                  box.to - PANEL.width - 20,
                ) - box.origin,
              top: Math.max(clear, top),
            }}
            onClose={() => {
              setPicked(null);
              ball.current?.focus({ preventScroll: true });
            }}
          />
        </div>
      )}
    </>
  );
}

function Lifted({
  land,
  center,
  events,
  onDown,
}: {
  land?: Land;
  center: Center;
  events: number;
  onDown?: () => void;
}) {
  if (!land) return null;
  const grow = Math.min(2.4, Math.max(1.12, 3.6 / land.size));
  return (
    <g
      className={`piece piece-quick pointer-events-none ${onDown ? "piece-down" : "piece-up"}`}
      onAnimationEnd={onDown}
      style={
        {
          "--tone": landTone(events),
          "--rise": "-12px",
          "--grow": grow,
          "--drop": `${14 / grow}px`,
          "--blur": `${10 / grow}px`,
        } as React.CSSProperties
      }
    >
      <path data-lifted={land.code} d={drawLand(center, land)} />
    </g>
  );
}

/** A few names on the visible part, never one over another. */
function placeChips(
  center: Center,
  countries: MapCountry[],
  box: Box,
  clear: number,
): Chip[] {
  const scale = box.width / (2 * RADIUS);
  const most = box.to < 768 ? 3 : 5;
  const rank = (c: MapCountry) => {
    const place = FIRST.indexOf(c.code);
    return place === -1 ? c.events : 10_000 - place;
  };
  const taken: { x: number; y: number; width: number }[] = [];
  const chips: Chip[] = [];
  for (const country of countries.filter((c) => c.events).toSorted((a, b) => rank(b) - rank(a))) {
    const land = byCode.get(country.code);
    const spot = land && spotOn(center, land);
    if (!spot || chips.length === most) continue;
    const x = box.left + (spot.x + RADIUS) * scale;
    const y = (spot.y + RADIUS) * scale;
    const width = 96 + country.name.length * 8.5;
    const left = spot.x < 0 ? x - width > box.from + 12 : x + width > box.to - 12;
    const from = left ? x - width : x;
    if (from < box.from + 12 || from + width > box.to - 12) continue;
    if (y < clear + 24 || y > box.shown - 40) continue;
    if (taken.some((t) => from < t.x + t.width + 28 && t.x < from + width + 28 && Math.abs(t.y - y) < 74)) continue;
    taken.push({ x: from, y, width });
    chips.push({ ...country, ...spot, left });
  }
  return chips;
}
