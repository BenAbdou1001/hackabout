import { NextResponse } from "next/server";
import { cityAround, cityKey, searchCities, type City } from "@/lib/cities";

const COUNTRIES = new Intl.DisplayNames("en", { type: "region" });
const view = (city: City) => ({
  key: cityKey(city),
  name: city.name,
  code: city.country,
  country: COUNTRIES.of(city.country) ?? city.country,
});

/** Cities that start with these letters. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 60) ?? "";
  return NextResponse.json(searchCities(q).map(view));
}

/** The city around a visitor. Their position is sent in the body, so that no log keeps it. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const [lat, lon] = [Number(body?.lat), Number(body?.lon)];
  if (body?.lat == null || body?.lon == null || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) {
    return NextResponse.json({ error: "Unknown position" }, { status: 400 });
  }
  return NextResponse.json(view(cityAround({ lat, lon })));
}
