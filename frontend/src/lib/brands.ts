import type { ApiEvent } from "./types";

export type Brand = {
  /** Host of the official site. */
  host: string;
  /** Without the year of the edition. */
  name: string;
  logo: string;
  width: number;
  height: number;
  /** Colors of the event: behind its logo, its name, the rest of the text. */
  plate: string;
  text: string;
  soft: string;
  /** The logo carries the dates of one year: not used for another one. */
  year?: number;
};

/** The events the press talks about most, the biggest first. Logos come from their official sites. */
const BRANDS: Brand[] = [
  { host: "websummit.com", name: "Web Summit", logo: "web-summit.webp", width: 1200, height: 213, plate: "#eef1f0", text: "#141a29", soft: "#434b5e", year: 2027 },
  { host: "ces.tech", name: "CES", logo: "ces.svg", width: 133, height: 32, plate: "#2b32b2", text: "#ffffff", soft: "#dadcfb" },
  { host: "mwcbarcelona.com", name: "MWC Barcelona", logo: "mwc.webp", width: 227, height: 91, plate: "#c2185b", text: "#ffffff", soft: "#ffe0ec" },
  { host: "sxsw.com", name: "SXSW", logo: "sxsw.webp", width: 1000, height: 278, plate: "#f79a30", text: "#2a1600", soft: "#4a2a00" },
  { host: "gitexafrica.com", name: "GITEX Africa", logo: "gitex-africa.webp", width: 640, height: 423, plate: "#14694f", text: "#ffffff", soft: "#d4f0e5" },
  { host: "slush.org", name: "Slush", logo: "slush.svg", width: 519, height: 169, plate: "#111111", text: "#ffffff", soft: "#d6d6d6" },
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
