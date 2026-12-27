import { TYPES } from "@/lib/format";

const GREEN = "bg-[#ddf3e7] text-[#0b5a3d]";
const BLUE = "bg-[#e3eaff] text-[#1b43c4]";
const YELLOW = "bg-[#fdefc8] text-[#7a4d00]";
const VIOLET = "bg-[#ebe5fc] text-[#5a34a8]";

const COLORS: Record<string, string> = {
  conference: GREEN,
  hackathon: BLUE,
  ctf: BLUE,
  meetup: YELLOW,
  startup_weekend: YELLOW,
  workshop: VIOLET,
  bootcamp: VIOLET,
};

export function TypeTag({ type, className = "" }: { type: string; className?: string }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-xl px-2.5 py-1 text-[13px] leading-[18px] font-medium whitespace-nowrap ${COLORS[type] ?? "bg-[#eef1f6] text-soft"} ${className}`}
    >
      {TYPES[type] ?? "Event"}
    </span>
  );
}
