import { Flag } from "./Flag";

/** White label of a place on a map or on the globe. */
export function CountryChip({
  code,
  name,
  detail,
  className = "",
}: {
  code: string;
  name: string;
  detail: string;
  className?: string;
}) {
  return (
    <span
      className={`flex h-[38px] items-center gap-2 rounded-card bg-white pr-3.5 pl-2.5 font-medium whitespace-nowrap text-ink shadow-chip ${className}`}
    >
      <Flag code={code} className="w-[22px]" />
      {name}
      <span className="text-faint">{detail}</span>
    </span>
  );
}
