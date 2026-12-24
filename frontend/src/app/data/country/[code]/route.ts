import { NextResponse } from "next/server";
import { getStartingEvents } from "@/lib/api";
import { toView } from "@/lib/format";

/** Next two events of a country, for the panel of the map. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z]{2}$/.test(code)) {
    return NextResponse.json({ error: "Unknown country" }, { status: 400 });
  }
  try {
    const events = await getStartingEvents(2, { country: code.toUpperCase() });
    return NextResponse.json(events.map((e) => toView(e)));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Events unavailable" }, { status: 502 });
  }
}
