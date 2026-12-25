import { API_URL } from "@/lib/api";
import type { EventDetails, Session, User } from "@/lib/types";

const NOBODY: Session = { user: null, unread: 0, bookmarks: [] };

/** Who is logged in. Renews the session when the short-lived cookie has expired. */
export async function GET(request: Request) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  let cookie = request.headers.get("cookie") ?? "";
  if (!/(^|; )(access|refresh)_token=/.test(cookie)) return Response.json(NOBODY, { headers });

  const read = <T>(path: string): Promise<T | null> =>
    fetch(`${API_URL}${path}`, {
      headers: { cookie },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    }).then((r) => (r.ok ? (r.json() as Promise<T>) : null));

  try {
    let user = await read<User>("/auth/me");
    if (!user) {
      const renewed = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { cookie },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (!renewed.ok) return Response.json(NOBODY, { headers });
      const fresh = renewed.headers.getSetCookie();
      for (const value of fresh) headers.append("set-cookie", value);
      cookie = fresh.map((value) => value.split(";")[0]).join("; ");
      user = await read<User>("/auth/me");
    }
    if (!user) return Response.json(NOBODY, { headers });
    const [inbox, bookmarks] = await Promise.all([
      read<{ unread: number }>("/me/notifications?limit=1"),
      read<EventDetails[]>("/me/bookmarks?limit=100"),
    ]);
    const session: Session = {
      user,
      unread: inbox?.unread ?? 0,
      bookmarks: bookmarks?.map((e) => e.id) ?? [],
    };
    return Response.json(session, { headers });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Session unavailable" }, { status: 502, headers });
  }
}
