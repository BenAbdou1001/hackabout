import { NextResponse } from "next/server";
import { readFilters } from "@/lib/filters";
import { toView } from "@/lib/format";
import { listEvents } from "@/lib/listing";
import { PAGE_SIZES } from "@/lib/regions";

/** Next cards of a list: same address as the page, plus `page` and `size`. */
export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const page = Number(query.page);
  const size = Number(query.size);
  if (!Number.isInteger(page) || page < 1 || page > 10_000 || !PAGE_SIZES.includes(size)) {
    return NextResponse.json({ error: "Unknown page" }, { status: 400 });
  }
  try {
    const { items } = await listEvents(readFilters(query), page, size);
    return NextResponse.json(items.map((e) => toView(e)));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Events unavailable" }, { status: 502 });
  }
}
