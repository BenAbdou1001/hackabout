import { getCountries } from "@/lib/api";
import {
  footerPicture,
  isRegion,
  piecePicture,
  regionPicture,
  windowPicture,
  worldPicture,
} from "@/lib/pictures";

async function draw(kind: string, name: string, query: URLSearchParams): Promise<string | null> {
  if (kind === "footer") return footerPicture();
  if (kind === "piece" && !query.has("tone")) return piecePicture(name);
  const known =
    kind === "region" ? isRegion(name) : ["window", "piece", "world"].includes(kind);
  if (!known) return null;
  // Without the API the map is still useful, only without its tones.
  const countries = await getCountries().catch(() => []);
  const counts = new Map(countries.map((c) => [c.code, c.upcoming_events]));
  if (kind === "world") return worldPicture(counts);
  if (kind === "piece") return piecePicture(name, counts);
  if (isRegion(name)) return regionPicture(name, counts);
  return windowPicture(
    name,
    query.get("size") === "large" ? "large" : "small",
    counts,
    query.has("night"),
  );
}

/** /map/region/europe, /map/window/DZ?size=large, /map/piece/DZ, /map/world/flat, /map/footer/americas */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ kind: string; name: string }> },
) {
  const { kind, name } = await params;
  const svg = await draw(kind, name, new URL(request.url).searchParams);
  if (!svg) return new Response("Not found", { status: 404 });
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=300" },
  });
}
