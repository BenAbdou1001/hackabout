"use client";

import { Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { plural } from "@/lib/format";
import { labelColor, tone } from "@/lib/tones";
import { Flag } from "../Flag";
import { CountryPanel } from "./CountryPanel";
import { Prefetch } from "./Prefetch";
import {
  aim,
  between,
  clampView,
  DETAIL_FROM,
  fitBox,
  growthOf,
  HOME,
  neighbor,
  scaleOf,
  toPixels,
  toUnits,
  WORLD,
  ZONES,
  zoomAt,
  type Detail,
  type Piece,
  type Size,
  type View,
} from "./world";

const PANEL = { width: 300, height: 300, gap: 24 };
const FLIGHT = 420;

const addressOf = (code: string) => `/country/${code.toLowerCase()}`;
const transformOf = (v: View) => `translate(${v.x}px, ${v.y}px) scale(${v.k})`;

/** The flat map. Redrawn only when the numbers change, never while it moves. */
const Land = memo(function Land({ pieces, land }: { pieces: Piece[]; land: string }) {
  return (
    <>
      <path d={land} fill="var(--color-seam)" />
      {pieces.map((p) => (
        <path key={p.code} data-code={p.code} d={p.d} fill={tone(p.events)} />
      ))}
    </>
  );
});

function Label({ piece, unit }: { piece: Piece; unit: number }) {
  return (
    <text
      x={piece.x}
      y={piece.y - 2 * unit}
      fontSize={12 * unit}
      fontWeight={600}
      textAnchor="middle"
      fill={labelColor(piece.events)}
      className="pointer-events-none select-none"
    >
      {piece.name}
      <tspan x={piece.x} dy="1.25em" fontWeight={400}>
        {piece.events}
      </tspan>
    </text>
  );
}

const fits = (piece: Piece, pixelsPerUnit: number) =>
  piece.events > 0 && piece.room * pixelsPerUnit > piece.name.length * 6.6 + 4;

function Lifted({
  piece,
  unit,
  up,
  onDown,
}: {
  piece: Piece;
  unit: number;
  up: boolean;
  onDown?: () => void;
}) {
  const grow = growthOf(piece, 1 / unit);
  return (
    <g
      className={`piece ${up ? "piece-up piece-quick" : "piece-down piece-quick"}`}
      onAnimationEnd={up ? undefined : onDown}
      style={
        {
          "--tone": tone(piece.events),
          "--rise": `${-10 * unit}px`,
          "--grow": grow,
          "--drop": `${(12 * unit) / grow}px`,
          "--blur": `${(8 * unit) / grow}px`,
        } as React.CSSProperties
      }
    >
      {/* The flat country under it keeps receiving the pointer: the lift never makes it flicker. */}
      <path d={piece.d} className="pointer-events-none" />
    </g>
  );
}

/**
 * A country rises under the pointer and one click opens its page.
 * While the map moves, only its transform changes: React draws again once it has stopped.
 */
export function PuzzleMap({ pieces: simple }: { pieces: Piece[] }) {
  const router = useRouter();
  const frame = useRef<HTMLDivElement>(null);
  const layer = useRef<SVGGElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, [number, number]>());
  const dragged = useRef(false);
  const touch = useRef(false);
  const live = useRef<View>(HOME);
  const paint = useRef(0);
  const flight = useRef(0);
  const [size, setSize] = useState<Size>({ width: WORLD.width, height: WORLD.height });
  const [view, setView] = useState<View>(HOME);
  const [moving, setMoving] = useState(false);
  const [zone, setZone] = useState<string | null>(null);
  /** The lifted country, under the pointer or reached with the arrows. */
  const [active, setActive] = useState<string | null>(null);
  const [byKeyboard, setByKeyboard] = useState(false);
  /** The country tapped with a finger: its panel is open. */
  const [picked, setPicked] = useState<string | null>(null);
  const lifted = picked ?? active;
  const [last, setLast] = useState<{ lifted: string | null; leaving: string | null }>({
    lifted: null,
    leaving: null,
  });
  // Remember the previous country while it goes back to its place.
  if (last.lifted !== lifted) setLast({ lifted, leaving: last.lifted });

  const [detail, setDetail] = useState<Detail | null>(null);
  const fine = detail && view.k >= DETAIL_FROM ? detail : null;
  const pieces = useMemo(
    () => (fine ? simple.map((p) => ({ ...p, d: fine.countries[p.code] ?? p.d })) : simple),
    [fine, simple],
  );
  const land = fine?.land ?? WORLD.land;
  const byCode = useMemo(() => new Map(pieces.map((p) => [p.code, p])), [pieces]);
  const withEvents = useMemo(() => pieces.filter((p) => p.events > 0), [pieces]);
  const scale = scaleOf(size);
  const unit = 1 / (scale * view.k);

  // Loaded once the page is ready, so that the first zoom already has its outlines.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch("/map-detail.json", { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then(setDetail)
        .catch(() => {});
    }, 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  /** Moves the map on the next frame, without React. */
  const move = useCallback((next: View) => {
    live.current = next;
    paint.current ||= requestAnimationFrame(() => {
      paint.current = 0;
      if (layer.current) layer.current.style.transform = transformOf(live.current);
    });
  }, []);

  const settle = useCallback(() => {
    setView(live.current);
    setMoving(false);
  }, []);

  const fly = useCallback(
    (to: View) => {
      cancelAnimationFrame(flight.current);
      const from = live.current;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        move(to);
        settle();
        return;
      }
      setMoving(true);
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, now - start) / FLIGHT);
        move(between(from, to, 1 - (1 - t) ** 3));
        if (t < 1) flight.current = requestAnimationFrame(step);
        else {
          live.current = to;
          settle();
        }
      };
      flight.current = requestAnimationFrame(step);
    },
    [move, settle],
  );

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const next = { width: element.clientWidth, height: element.clientHeight };
      cancelAnimationFrame(flight.current);
      setSize(next);
      move(clampView(live.current, next));
      settle();
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(flight.current);
      cancelAnimationFrame(paint.current);
      paint.current = 0;
    };
  }, [move, settle]);

  const place = useCallback((e: { clientX: number; clientY: number }): [number, number] => {
    const box = frame.current!.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  }, []);

  // Pinching on a trackpad is a wheel event with ctrlKey. A plain wheel scrolls the page.
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    let idle: ReturnType<typeof setTimeout>;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      cancelAnimationFrame(flight.current);
      const [px, py] = toUnits(...place(e), size);
      setMoving(true);
      setZone(null);
      move(zoomAt(live.current, Math.exp(-e.deltaY / 100), px, py, size));
      clearTimeout(idle);
      idle = setTimeout(settle, 140);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearTimeout(idle);
      element.removeEventListener("wheel", onWheel);
    };
  }, [move, place, settle, size]);

  const aimed = (e: React.MouseEvent): string | null => {
    const under = (e.target as Element).closest("[data-code]")?.getAttribute("data-code") ?? null;
    const [ux, uy] = toUnits(...place(e), size);
    return aim(pieces, (ux - view.x) / view.k, (uy - view.y) / view.k, unit, under);
  };

  /** Above the country when it is small enough, otherwise above the pointer. */
  const moveTip = (code: string | null, px: number, py: number) => {
    const piece = code ? byCode.get(code) : undefined;
    if (!piece) return;
    const [x0, y0] = toPixels(piece.box[0]!, piece.box[1]!, view, size);
    const [x1, y1] = toPixels(piece.box[2]!, piece.box[3]!, view, size);
    const small = y1 - y0 < 170 && y0 > 90;
    const grown = ((growthOf(piece, scale * view.k) - 1) * (y1 - y0)) / 2;
    const [x, y] = small ? [(x0 + x1) / 2, y0 - grown - 8] : [px, py];
    const half = (tip.current?.offsetWidth ?? 180) / 2 + 8;
    const left = Math.min(Math.max(x, half), Math.max(half, size.width - half));
    frame.current?.style.setProperty("--tip", `translate(${left}px, ${Math.max(y - 14, 60)}px)`);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    const now = place(e);
    if (!before) {
      if (e.pointerType !== "mouse" || moving) return;
      const code = aimed(e);
      moveTip(code, ...now);
      setByKeyboard(false);
      setActive(code);
      return;
    }
    if (!dragged.current && Math.hypot(now[0] - before[0], now[1] - before[1]) < 5) return;
    if (!dragged.current) {
      dragged.current = true;
      setMoving(true);
      setActive(null);
      setZone(null);
      // Only now: capturing earlier would steal the click from the country.
      frame.current?.setPointerCapture(e.pointerId);
    }
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, now);
    const v = live.current;
    if (!other) {
      const x = v.x + (now[0] - before[0]) / scale;
      const y = v.y + (now[1] - before[1]) / scale;
      move(clampView({ k: v.k, x, y }, size));
      return;
    }
    const factor =
      Math.hypot(now[0] - other[0], now[1] - other[1]) /
      Math.max(1, Math.hypot(before[0] - other[0], before[1] - other[1]));
    const [px, py] = toUnits((now[0] + other[0]) / 2, (now[1] + other[1]) / 2, size);
    move(zoomAt(v, factor, px, py, size));
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (pointers.current.size === 0 && dragged.current) settle();
  };

  const onClick = (e: React.MouseEvent) => {
    if (dragged.current) return; // end of a drag, not a click
    const code = aimed(e);
    if (touch.current) setPicked(code === picked ? null : code);
    else if (code && (e.metaKey || e.ctrlKey)) window.open(addressOf(code), "_blank", "noopener");
    else if (code) router.push(addressOf(code));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const from = active ? byCode.get(active) : undefined;
      const next = from ? neighbor(from, e.key, withEvents) : withEvents[0];
      if (!next) return;
      moveTip(next.code, ...toPixels(next.x, next.y, view, size));
      setByKeyboard(true);
      setActive(next.code);
    } else if ((e.key === "Enter" || e.key === " ") && active) {
      e.preventDefault();
      router.push(addressOf(active));
    }
  };

  const zoom = (factor: number) => {
    setZone(null);
    fly(zoomAt(live.current, factor, WORLD.width / 2, WORLD.height / 2, size));
  };

  const activePiece = active && !moving && !picked ? byCode.get(active) : undefined;
  const pickedPiece = picked ? byCode.get(picked) : undefined;
  const liftedPiece = lifted ? byCode.get(lifted) : undefined;
  const leavingPiece =
    last.leaving && last.leaving !== lifted ? byCode.get(last.leaving) : undefined;
  const button =
    "grid size-11 place-items-center rounded-lg bg-white ring-1 ring-ink/12 transition duration-150 hover:bg-hover active:scale-[0.98] disabled:text-faint disabled:hover:bg-white";
  const chip = (on: boolean) =>
    `h-9 shrink-0 rounded-md px-3 text-sm font-medium transition-colors duration-150 ${on ? "bg-ink text-white" : "hover:bg-hover"}`;

  return (
    <div className="relative" onKeyDown={(e) => e.key === "Escape" && setPicked(null)}>
      <div className="relative">
        <div
          ref={frame}
          tabIndex={0}
          role="application"
          aria-label="World map. Use the arrow keys to move between countries, Enter to open one. A list of countries is available below."
          onKeyDown={onKeyDown}
          onBlur={() => byKeyboard && setActive(null)}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            touch.current = e.pointerType !== "mouse";
            cancelAnimationFrame(flight.current);
            if (pointers.current.size === 0) dragged.current = false;
            if (moving && pointers.current.size === 0) settle();
            pointers.current.set(e.pointerId, place(e));
          }}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setActive(null);
            if (!dragged.current) onPointerEnd(e);
          }}
          onClick={onClick}
          className={`relative h-[min(460px,62svh)] w-full touch-pan-y overflow-hidden focus:outline-none focus-visible:inset-ring-2 focus-visible:inset-ring-ink md:h-[clamp(480px,calc(100svh-238px),51vw)] ${moving ? "cursor-grabbing" : active ? "cursor-pointer" : "cursor-grab"}`}
        >
          <svg
            viewBox={`0 0 ${WORLD.width} ${WORLD.height}`}
            preserveAspectRatio="xMidYMid slice"
            aria-hidden
            className="block size-full"
          >
            <g ref={layer} style={{ transform: transformOf(view), transformOrigin: "0 0" }}>
              <path
                d={land}
                transform={`translate(0 ${2 / view.k})`}
                fill="#0a1410"
                fillOpacity={0.18}
              />
              <Land pieces={pieces} land={land} />
              {[leavingPiece, liftedPiece].map(
                (piece) =>
                  piece && (
                    <path
                      key={`hole-${piece.code}`}
                      d={piece.d}
                      fill="var(--color-seam)"
                      className="pointer-events-none"
                    />
                  ),
              )}
              <g className={`transition-opacity duration-150 ${moving ? "opacity-0" : ""}`}>
                {pieces
                  .filter((p) => p.code !== lifted && fits(p, scale * view.k))
                  .map((p) => (
                    <Label key={p.code} piece={p} unit={unit} />
                  ))}
              </g>
              {leavingPiece && (
                <Lifted
                  key={`down-${leavingPiece.code}`}
                  piece={leavingPiece}
                  unit={unit}
                  up={false}
                  onDown={() => setLast((l) => ({ ...l, leaving: null }))}
                />
              )}
              {liftedPiece && (
                <Lifted key={`up-${liftedPiece.code}`} piece={liftedPiece} unit={unit} up />
              )}
            </g>
          </svg>
          {activePiece && (
            <div
              ref={tip}
              style={{ transform: "var(--tip)" }}
              className="pointer-events-none absolute top-0 left-0 z-10"
            >
              <div className="flex -translate-x-1/2 -translate-y-full items-center gap-3 rounded-lg bg-ink py-2 pr-4 pl-2 whitespace-nowrap text-white">
                <Flag code={activePiece.code} className="w-11" />
                <p className="text-[13px] leading-[1.35]">
                  <span className="block text-[15px] font-semibold">{activePiece.name}</span>
                  {activePiece.events ? plural(activePiece.events, "event") : "No events yet"}
                </p>
              </div>
              <Prefetch key={activePiece.code} href={addressOf(activePiece.code)} />
            </div>
          )}
        </div>
        <div className="absolute right-4 bottom-4 flex gap-2 md:right-6 xl:right-12 xl:bottom-6 2xl:right-[calc(50%-672px)]">
          <button
            type="button"
            aria-label="Zoom out"
            disabled={view.k <= HOME.k}
            onClick={() => zoom(1 / 1.8)}
            className={button}
          >
            <Minus size={20} strokeWidth={1.75} />
          </button>
          <button type="button" aria-label="Zoom in" onClick={() => zoom(1.8)} className={button}>
            <Plus size={20} strokeWidth={1.75} />
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {byKeyboard &&
          activePiece &&
          `${activePiece.name}, ${plural(activePiece.events, "upcoming event")}`}
      </p>
      {pickedPiece && (
        <CountryPanel
          key={pickedPiece.code}
          country={pickedPiece}
          position={panelPosition(pickedPiece, view, size)}
          onClose={() => {
            setPicked(null);
            frame.current?.focus({ preventScroll: true });
          }}
        />
      )}
      <div
        role="group"
        aria-label="Zoom on a part of the world"
        className="mx-4 mt-3 flex gap-0.5 overflow-x-auto rounded-lg bg-white p-1 ring-1 ring-ink/12 [scrollbar-width:none] md:mx-6 md:w-max xl:absolute xl:right-[156px] xl:bottom-6 xl:m-0 min-[1400px]:right-auto min-[1400px]:left-1/2 min-[1400px]:-translate-x-1/2"
      >
        <button
          type="button"
          aria-pressed={!zone && view.k === 1}
          className={chip(!zone && view.k === 1)}
          onClick={() => {
            setZone(null);
            fly(clampView(HOME, size));
          }}
        >
          World
        </button>
        {ZONES.map(({ name, box }) => (
          <button
            key={name}
            type="button"
            aria-pressed={zone === name}
            className={chip(zone === name)}
            onClick={() => {
              setZone(name);
              fly(fitBox(box, size));
            }}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Right of the country if there is room, otherwise left, always inside the map. */
function panelPosition(piece: Piece, view: View, size: Size): { left: number; top: number } {
  const [x0, y0] = toPixels(piece.box[0]!, piece.box[1]!, view, size);
  const [x1] = toPixels(piece.box[2]!, piece.box[3]!, view, size);
  const max = size.width - PANEL.width;
  const right = x1 + PANEL.gap;
  const left = right <= max ? right : Math.max(0, x0 - PANEL.gap - PANEL.width);
  return {
    left: Math.max(0, Math.min(max, left)),
    top: Math.max(0, Math.min(size.height - PANEL.height, y0)),
  };
}
