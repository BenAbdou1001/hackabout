"use client";

import { createContext, use, useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@/lib/types";

const NOBODY: Session = { user: null, unread: 0, bookmarks: [] };

type Value = Session & {
  /** False until we know whether someone is logged in. */
  ready: boolean;
  reload: () => Promise<void>;
  change: (part: Partial<Session>) => void;
};

const Context = createContext<Value>({
  ...NOBODY,
  ready: false,
  reload: async () => {},
  change: () => {},
});

export const useSession = () => use(Context);

const load = (): Promise<Session> =>
  fetch("/data/session")
    .then((r) => (r.ok ? r.json() : NOBODY))
    .catch(() => NOBODY);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    let current = true;
    load().then((s) => current && setSession(s));
    return () => {
      current = false;
    };
  }, []);

  const reload = useCallback(async () => setSession(await load()), []);
  const change = useCallback(
    (part: Partial<Session>) => setSession((s) => ({ ...(s ?? NOBODY), ...part })),
    [],
  );
  const value = useMemo(
    () => ({ ...(session ?? NOBODY), ready: session !== null, reload, change }),
    [session, reload, change],
  );
  return <Context value={value}>{children}</Context>;
}
