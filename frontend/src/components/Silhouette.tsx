/** The piece of the event's country, or the whole world for an online event. */
export function Silhouette({ code, className = "" }: { code: string | null; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize
    <img
      src={`/map/piece/${code ?? "WORLD"}`}
      alt=""
      width={104}
      height={104}
      loading="lazy"
      className={className}
    />
  );
}
