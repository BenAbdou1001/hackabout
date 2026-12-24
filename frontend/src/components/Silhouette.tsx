import { silhouette, worldSilhouette } from "@/lib/geo";

const SIZE = 104;

/** The piece of the event's country, or the whole world for an online event. */
export function Silhouette({ code, className = "" }: { code: string | null; className?: string }) {
  const d = (code && silhouette(code, SIZE)) || worldSilhouette(SIZE);
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden className={className}>
      <path d={d} fill="var(--color-ink)" />
    </svg>
  );
}
