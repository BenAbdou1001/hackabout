import { NextResponse } from "next/server";
import { getEvents } from "@/lib/api";
import { toApiParams } from "@/lib/filters";
import { toView } from "@/lib/format";
import { PAGE_SIZE } from "@/lib/regions";

/** Next rows of a list: same address as the page, plus `page`. */
export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const page = Number(query.page);
  if (!Number.isInteger(page) || page < 1 || page > 10_000) {
    return NextResponse.json({ error: "Unknown page" }, { status: 400 });
  }
  const params = toApiParams(query);
  params.set("page", String(page));
  params.set("page_size", String(PAGE_SIZE));
  try {
    const { items } = await getEvents(params);
    return NextResponse.json(items.map((e) => toView(e)));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Events unavailable" }, { status: 502 });
  }
}
