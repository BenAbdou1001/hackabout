import { API_URL } from "@/lib/api";

/**
 * The browser only talks to the site, which passes the requests of the account on to the API.
 * Cookies then belong to the site, and the API does not have to be public.
 */
const OPEN = new Set(["auth", "me", "events"]);
const MAX_BODY = 200_000;

async function forward(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await params;
  if (!OPEN.has(path[0] ?? "") || path.some((p) => p === ".." || p === ".")) {
    return Response.json({ error: { message: "Not found" } }, { status: 404 });
  }
  const headers = new Headers();
  for (const name of ["cookie", "content-type", "origin", "x-forwarded-for"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const body = hasBody ? await request.arrayBuffer() : undefined;
  if (body && body.byteLength > MAX_BODY) {
    return Response.json({ error: { message: "Too much text" } }, { status: 413 });
  }
  let answer: Response;
  try {
    answer = await fetch(
      `${API_URL}/${path.map(encodeURIComponent).join("/")}${new URL(request.url).search}`,
      {
        method: request.method,
        headers,
        body: body?.byteLength ? body : undefined,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      },
    );
  } catch (error) {
    console.error(error);
    return Response.json(
      { error: { message: "Our server is not answering. Try again in a moment." } },
      { status: 502 },
    );
  }
  const out = new Headers({ "Cache-Control": "no-store" });
  for (const name of ["content-type", "location", "retry-after"]) {
    const value = answer.headers.get(name);
    if (value) out.set(name, value);
  }
  for (const cookie of answer.headers.getSetCookie()) out.append("set-cookie", cookie);
  return new Response(answer.status === 204 ? null : answer.body, {
    status: answer.status,
    headers: out,
  });
}

export { forward as DELETE, forward as GET, forward as PATCH, forward as POST, forward as PUT };
