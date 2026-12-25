/** Conversions between the clock of a place and UTC, for the forms. */

function offset(date: Date, zone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(date);
  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return (
    Date.UTC(read("year"), read("month") - 1, read("day"), read("hour"), read("minute")) -
    Math.floor(date.getTime() / 60_000) * 60_000
  );
}

/** "2027-01-14" and "09:00" in Algiers: "2027-01-14T08:00:00.000Z". Without a time: the day itself. */
export function toIso(day: string, time: string, zone: string): string | null {
  if (!day) return null;
  const wall = Date.parse(`${day}T${time || "00:00"}:00Z`);
  if (Number.isNaN(wall)) return null;
  if (!time) return new Date(wall).toISOString();
  // Twice: the first guess may fall on the other side of a clock change.
  let utc = wall - offset(new Date(wall), zone);
  utc = wall - offset(new Date(utc), zone);
  return new Date(utc).toISOString();
}

export function fromIso(iso: string | null, zone: string): { day: string; time: string } {
  if (!iso) return { day: "", time: "" };
  const date = new Date(iso);
  if (date.getTime() % 86_400_000 === 0) return { day: iso.slice(0, 10), time: "" };
  const local = new Date(date.getTime() + offset(date, zone)).toISOString();
  return { day: local.slice(0, 10), time: local.slice(11, 16) };
}
