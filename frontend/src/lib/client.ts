/** Calls to the API from the browser, through /api. */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Messages by form field, when the API refuses some of them. */
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

type Detail = { loc?: (string | number)[]; msg?: string };

function toError(status: number, body: unknown): ApiError {
  const { error, detail } = (body ?? {}) as { error?: { message?: unknown }; detail?: Detail[] };
  if (Array.isArray(detail)) {
    const fields: Record<string, string> = {};
    let general = "";
    for (const { loc, msg = "Invalid value" } of detail) {
      const text = msg.replace(/^Value error, /, "");
      const field = loc?.[1];
      if (typeof field === "string") fields[field] ??= text;
      else general ||= text;
    }
    return new ApiError(status, general || "Some fields need a correction.", fields);
  }
  if (status === 429) return new ApiError(status, "Too many attempts. Try again in 15 minutes.");
  const message = typeof error?.message === "string" ? error.message : "";
  return new ApiError(status, message || "Something went wrong. Try again in a moment.");
}

let renewal: Promise<boolean> | null = null;

/** Several calls may expire together: they share a single renewal. */
function renew(): Promise<boolean> {
  renewal ??= fetch("/api/auth/refresh", { method: "POST" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      renewal = null;
    });
  return renewal;
}

export async function api<T = void>(path: string, method = "GET", body?: unknown): Promise<T> {
  const call = () =>
    fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).catch(() => {
      throw new ApiError(0, "No connection. Check your network and try again.");
    });
  let response = await call();
  // A wrong password also answers 401: nothing to renew then.
  if (response.status === 401 && path !== "/auth/login" && (await renew())) response = await call();
  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) throw toError(response.status, data);
  return data as T;
}

/** Page to open after the login: a page of this site only. */
export function safeNext(next: string | null | undefined): string {
  return next && /^\/(?![/\\])[^\\\p{C}]*$/u.test(next) ? next : "/";
}
