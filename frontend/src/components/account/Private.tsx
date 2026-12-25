"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client";
import type { User } from "@/lib/types";
import { useSession } from "../Session";
import { ActionButton } from "../ui";

/** Content for logged-in people; the others go through the login page and come back. */
export function Private({ children }: { children: (user: User) => React.ReactNode }) {
  const { user, ready } = useSession();
  const router = useRouter();
  const path = usePathname();
  const wasIn = useRef(false);
  useEffect(() => {
    if (user) wasIn.current = true;
    // Just logged out, or the account was deleted: back to the home page.
    else if (ready) router.replace(wasIn.current ? "/" : `/login?next=${encodeURIComponent(path)}`);
  }, [ready, user, router, path]);
  return user ? children(user) : <Waiting />;
}

export function Waiting() {
  return (
    <p className="min-h-60 text-soft" role="status">
      One moment...
    </p>
  );
}

/** Loads something of the account when the page opens, from a path or with its own function. */
export function Load<T>({
  path,
  load,
  onLoaded,
  children,
}: {
  path?: string;
  load?: () => Promise<T>;
  onLoaded?: (data: T) => void;
  children?: (data: T, set: (data: T) => void) => React.ReactNode;
}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const start = useEffectEvent(() => (load ? load() : api<T>(path ?? "")));
  const finish = useEffectEvent((found: T) => {
    setData(found);
    onLoaded?.(found);
  });
  useEffect(() => {
    let current = true;
    start()
      .then((found) => current && finish(found))
      .catch((e) => {
        if (current) setError(e instanceof ApiError ? e.message : "Something went wrong.");
      });
    return () => {
      current = false;
    };
  }, [path, attempt]);
  if (data !== null) return children?.(data, setData);
  if (!error) return <Waiting />;
  return (
    <div className="min-h-60 space-y-4">
      <p>{error}</p>
      <ActionButton
        onClick={() => {
          setError("");
          setAttempt(attempt + 1);
        }}
      >
        Try again
      </ActionButton>
    </div>
  );
}
