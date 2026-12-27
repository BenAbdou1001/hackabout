import { readDistance } from "@/lib/filters";
import { getCountries } from "@/lib/api";
import { areaPicture, cityPicture, regionPicture } from "@/lib/pictures";
import { countriesOf, REGIONS } from "@/lib/regions";

async function regionCard(name: string): Promise<string | null> {
  const region = REGIONS.find((r) => r.id === name);
  if (!region) return null;
  return regionPicture(name, new Set(countriesOf(region.id, await getCountries()).map((c) => c.code)));
}

/** /map/region/europe, /map/area/world, /map/area/DZ, /map/city/FR?at=2.35,48.85&km=50 */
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
        : kind === "region"
          ? await regionCard(name)
          : null;
  if (!svg) return new Response("Not found", { status: 404 });
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" },
  });
}
