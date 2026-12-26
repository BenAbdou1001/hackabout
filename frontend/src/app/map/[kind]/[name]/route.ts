import { readDistance } from "@/lib/filters";
import { areaPicture, cityPicture } from "@/lib/pictures";

/** /map/area/world, /map/area/DZ, /map/city/FR?at=2.35,48.85&km=50 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ kind: string; name: string }> },
) {
  const { kind, name } = await params;
  const query = new URL(request.url).searchParams;
  const [lon = NaN, lat = NaN] = (query.get("at") ?? "").split(",").map(Number);
  const svg =
    kind === "area"
      ? areaPicture(name)
      : kind === "city"
        ? cityPicture(name, lon, lat, readDistance(query.get("km") ?? undefined))
        : null;
  if (!svg) return new Response("Not found", { status: 404 });
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" },
  });
}
