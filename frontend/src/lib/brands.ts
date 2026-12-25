import type { ApiEvent } from "./types";

export type Brand = {
  /** Host of the official site. */
  host: string;
  logo: string;
  width: number;
  height: number;
  /** Color of the event, behind its logo. */
  plate: string;
  /** The logo carries the dates of one year: not used for another one. */
  year?: number;
};

/** The events the press talks about most, the biggest first. Logos come from their official sites. */
const BRANDS: Brand[] = [
  { host: "websummit.com", logo: "web-summit.webp", width: 1200, height: 213, plate: "#eef1f0", year: 2027 },
  { host: "ces.tech", logo: "ces.svg", width: 133, height: 32, plate: "#1e2154" },
  { host: "mwcbarcelona.com", logo: "mwc.webp", width: 227, height: 91, plate: "#0c1233" },
  { host: "sxsw.com", logo: "sxsw.webp", width: 1000, height: 278, plate: "#f79a30" },
  { host: "gitexafrica.com", logo: "gitex-africa.webp", width: 640, height: 423, plate: "#14352b" },
  { host: "slush.org", logo: "slush.svg", width: 519, height: 169, plate: "#111111" },
];

const rankOf = (event: Pick<ApiEvent, "registration_url">): number => {
  if (!event.registration_url || !URL.canParse(event.registration_url)) return -1;
  const host = new URL(event.registration_url).hostname.replace(/^www\./, "");
  return BRANDS.findIndex((b) => b.host === host);
};

export function brandOf(event: Pick<ApiEvent, "registration_url" | "starts_at">): Brand | null {
  const brand = BRANDS[rankOf(event)];
  if (!brand || (brand.year && !event.starts_at?.startsWith(String(brand.year)))) return null;
  return brand;
}

/** Most famous first; the ones without a known logo keep their order, at the end. */
export function byFame<T extends Pick<ApiEvent, "registration_url">>(events: T[]): T[] {
  const place = (event: T) => {
    const rank = rankOf(event);
    return rank === -1 ? BRANDS.length : rank;
  };
  return events.toSorted((a, b) => place(a) - place(b));
}
