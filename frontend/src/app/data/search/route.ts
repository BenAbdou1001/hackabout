import { NextResponse } from "next/server";
import { searchEvents } from "@/lib/api";
import { toView } from "@/lib/format";

/** Suggestions of the search bar. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  if (q.length < 2) return NextResponse.json([]);
  try {
    const { items } = await searchEvents(q);
    return NextResponse.json(items.map((e) => toView(e)));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Search unavailable" }, { status: 502 });
  }
}
