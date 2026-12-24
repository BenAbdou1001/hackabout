"use client";

import { Minus, Plus } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { plural } from "@/lib/format";
import { labelColor, tone } from "@/lib/tones";
import { CountryPanel } from "./CountryPanel";
import {
  clampView,
  growthOf,
  HOME,
  neighbor,
  scaleOf,
  toPixels,
  toUnits,
  WORLD,
  zoomAt,
  type Piece,
  type Size,
  type View,
} from "./world";

const PANEL = { width: 300, height: 300, gap: 24 };

/** The flat map. Redrawn only when the numbers change, never while it moves. */
const Land = memo(function Land({ pieces }: { pieces: Piece[] }) {
  return (
    <>
      <path d={WORLD.land} fill="var(--color-seam)" />
      {pieces.map((p) => (
        <path key={p.code} data-code={p.code} d={p.d} fill={tone(p.events)} className="cursor-pointer" />
      ))}
      {/* Larger click areas for the small countries that have events. */}
      {pieces
        .filter((p) => p.events > 0 && p.box[2]! - p.box[0]! < 12 && p.box[3]! - p.box[1]! < 12)
        .map((p) => (
          <circle
            key={p.code}
            data-code={p.code}
            cx={p.x}
            cy={p.y}
            r={6}
            fill="transparent"
            className="cursor-pointer"
          />
        ))}
    </>
  );
});

function Label({ piece, unit, white }: { piece: Piece; unit: number; white?: boolean }) {
  return (
    <text
      x={piece.x}
      y={piece.y - 2 * unit}
      fontSize={12 * unit}
      fontWeight={600}
      textAnchor="middle"
      fill={white ? "#fff" : labelColor(piece.events)}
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

function Lifted({ piece, scale, k, up, onDown }: { piece: Piece; scale: number; k: number; up: boolean; onDown?: () => void }) {
  const unit = 1 / (scale * k);
  const grow = growthOf(piece, scale * k);
  return (
    <g
      className={`piece ${up ? "piece-up" : "piece-down"}`}
      onAnimationEnd={up ? undefined : onDown}
      style={
        {
          "--tone": tone(piece.events),
          "--rise": `${-14 * unit}px`,
          "--grow": grow,
          "--drop": `${(16 * unit) / grow}px`,
          "--blur": `${(12 * unit) / grow}px`,
        } as React.CSSProperties
      }
    >
      <path data-code={piece.code} d={piece.d} className="cursor-pointer" />
      {up && fits(piece, scale * k) && <Label piece={piece} unit={unit} white />}
    </g>
  );
}

export function PuzzleMap({
  pieces,
  picked,
  byKeyboard,
  view,
  size,
  onPick,
  onView,
  onSize,
}: {
  pieces: Piece[];
  picked: string | null;
  /** The country was picked without a mouse: the panel takes the focus. */
  byKeyboard: boolean;
  view: View;
  size: Size;
  onPick: (code: string | null, byKeyboard?: boolean) => void;
  onView: (change: (view: View) => View) => void;
  onSize: (size: Size) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, [number, number]>());
  const moved = useRef(false);
  const [moving, setMoving] = useState(false);
  const [hover, setHover] = useState<{ code: string; x: number; y: number } | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [last, setLast] = useState<{ picked: string | null; leaving: string | null }>({
    picked: null,
    leaving: null,
  });
  // Remember the previous country while it goes back to its place.
  if (last.picked !== picked) setLast({ picked, leaving: last.picked });

  const byCode = useMemo(() => new Map(pieces.map((p) => [p.code, p])), [pieces]);
  const withEvents = useMemo(() => pieces.filter((p) => p.events > 0), [pieces]);
  const scale = scaleOf(size);
  const unit = 1 / (scale * view.k);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      onSize({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [onSize]);

  const place = useCallback((e: { clientX: number; clientY: number }): [number, number] => {
    const box = frame.current!.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  }, []);

  // Pinching on a trackpad is a wheel event with ctrlKey. A plain wheel scrolls the page.
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const [px, py] = toUnits(...place(e), size);
      onView((v) => zoomAt(v, Math.exp(-e.deltaY / 120), px, py, size));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [onView, place, size]);

  const onPointerMove = (e: React.PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    const now = place(e);
    if (!before) {
      if (e.pointerType !== "mouse") return;
      const code = (e.target as Element).closest("[data-code]")?.getAttribute("data-code");
      setHover(code ? { code, x: now[0], y: now[1] } : null);
      return;
    }
    if (!moved.current && Math.hypot(now[0] - before[0], now[1] - before[1]) < 5) return;
    if (!moved.current) {
      moved.current = true;
      setMoving(true);
      setHover(null);
      // Only now: capturing earlier would steal the click from the country.
      frame.current?.setPointerCapture(e.pointerId);
    }
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, now);
    onView((v) => {
      if (!other) {
        return clampView(
          { k: v.k, x: v.x + (now[0] - before[0]) / scale, y: v.y + (now[1] - before[1]) / scale },
          size,
        );
      }
      const factor =
        Math.hypot(now[0] - other[0], now[1] - other[1]) /
        Math.max(1, Math.hypot(before[0] - other[0], before[1] - other[1]));
      const [px, py] = toUnits((now[0] + other[0]) / 2, (now[1] + other[1]) / 2, size);
      return zoomAt(v, factor, px, py, size);
    });
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) setMoving(false);
  };

  const onClick = (e: React.MouseEvent) => {
    if (moved.current) return; // end of a drag, not a click
    const code = (e.target as Element).closest("[data-code]")?.getAttribute("data-code") ?? null;
    onPick(code === picked ? null : code);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const from = byCode.get(current ?? picked ?? "") ?? null;
      setCurrent((from ? neighbor(from, e.key, withEvents) : withEvents[0])?.code ?? null);
    } else if ((e.key === "Enter" || e.key === " ") && current) {
      e.preventDefault();
      onPick(current, true);
    }
  };

  const zoom = (factor: number) =>
    onView((v) => zoomAt(v, factor, WORLD.width / 2, WORLD.height / 2, size));

  const pickedPiece = picked ? byCode.get(picked) : undefined;
  const leavingPiece = last.leaving ? byCode.get(last.leaving) : undefined;
  const currentPiece = current ? byCode.get(current) : undefined;
  const hovered = hover && !moving ? byCode.get(hover.code) : undefined;
  const button =
    "grid size-11 place-items-center rounded-lg bg-white transition duration-150 hover:bg-hover active:scale-[0.98] disabled:text-faint disabled:hover:bg-white";

  return (
    <div className="relative" onKeyDown={(e) => e.key === "Escape" && onPick(null, true)}>
      <div
        ref={frame}
        tabIndex={0}
        role="application"
        aria-label="World map. Use the arrow keys to move between countries, Enter to pick one. A list of countries is available below."
        onKeyDown={onKeyDown}
        onBlur={() => setCurrent(null)}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          if (pointers.current.size === 0) moved.current = false;
          pointers.current.set(e.pointerId, place(e));
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={(e) => {
          setHover(null);
          if (!moved.current) onPointerEnd(e);
        }}
        onClick={onClick}
        className={`relative h-[440px] w-full touch-pan-y overflow-hidden focus:outline-none md:h-auto md:aspect-(--ratio) ${moving ? "cursor-grabbing" : ""}`}
        style={{ "--ratio": `${WORLD.width} / ${WORLD.height}` } as React.CSSProperties}
      >
        <svg
          viewBox={`0 0 ${WORLD.width} ${WORLD.height}`}
          preserveAspectRatio="xMidYMid slice"
          aria-hidden
          className="block size-full"
        >
          <g
            className={moving ? "" : "transition-transform duration-300 ease-out"}
            style={{
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
              transformOrigin: "0 0",
            }}
          >
            <path
              d={WORLD.land}
              transform={`translate(0 ${2 / view.k})`}
              fill="#0a1410"
              fillOpacity={0.18}
            />
            <Land pieces={pieces} />
            {pieces
              .filter((p) => p.code !== picked && fits(p, scale * view.k))
              .map((p) => (
                <Label key={p.code} piece={p} unit={unit} />
              ))}
            {currentPiece && (
              <path
                d={currentPiece.d}
                fill="none"
                stroke="var(--color-ink)"
                strokeWidth={4 * unit}
                strokeLinejoin="round"
                paintOrder="stroke"
              />
            )}
            {currentPiece && (
              <path
                d={currentPiece.d}
                fill={tone(currentPiece.events)}
                stroke="#fff"
                strokeWidth={1 * unit}
                strokeLinejoin="round"
              />
            )}
            {[leavingPiece, pickedPiece].map(
              (piece) =>
                piece && (
                  <path key={`hole-${piece.code}`} d={piece.d} fill="var(--color-seam)" className="pointer-events-none" />
                ),
            )}
            {leavingPiece && leavingPiece !== pickedPiece && (
              <Lifted
                key={`down-${leavingPiece.code}`}
                piece={leavingPiece}
                scale={scale}
                k={view.k}
                up={false}
                onDown={() => setLast((l) => ({ ...l, leaving: null }))}
              />
            )}
            {pickedPiece && (
              <Lifted key={`up-${pickedPiece.code}`} piece={pickedPiece} scale={scale} k={view.k} up />
            )}
          </g>
        </svg>
        {hovered && hovered.code !== picked && hover && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-3 py-1.5 text-[13px] whitespace-nowrap text-white"
            style={{ left: Math.min(Math.max(hover.x, 90), size.width - 90), top: Math.max(hover.y - 12, 34) }}
          >
            {hovered.name}, {hovered.events ? plural(hovered.events, "event") : "no events yet"}
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {currentPiece && `${currentPiece.name}, ${plural(currentPiece.events, "upcoming event")}`}
      </p>
      {pickedPiece && (
        <CountryPanel
          key={pickedPiece.code}
          country={pickedPiece}
          position={panelPosition(pickedPiece, view, size)}
          takeFocus={byKeyboard}
          onClose={() => {
            onPick(null);
            frame.current?.focus({ preventScroll: true });
          }}
        />
      )}
      <div className="absolute right-4 bottom-4 flex gap-2 md:right-0 md:bottom-0">
        <button type="button" aria-label="Zoom out" disabled={view.k <= HOME.k} onClick={() => zoom(1 / 1.8)} className={button}>
          <Minus size={20} strokeWidth={1.75} />
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => zoom(1.8)} className={button}>
          <Plus size={20} strokeWidth={1.75} />
        </button>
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
