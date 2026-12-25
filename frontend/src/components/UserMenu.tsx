"use client";

import { Bell, ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { api } from "@/lib/client";
import { useSession } from "./Session";
import { Button } from "./ui";

export const ACCOUNT_LINKS = [
  { href: "/bookmarks", name: "Bookmarks" },
  { href: "/my-events", name: "My events" },
  { href: "/account", name: "Account" },
];

export function useLogout() {
  const router = useRouter();
  const { reload } = useSession();
  return async () => {
    // Even if the server does not answer, show the real state of the session.
    await api("/auth/logout", "POST").catch(() => {});
    await reload();
    router.push("/");
  };
}

export function BellLink() {
  const { unread } = useSession();
  return (
    <Link
      href="/notifications"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      className="relative grid size-11 place-items-center rounded-lg hover:bg-ink/5"
    >
      <Bell size={20} strokeWidth={1.75} aria-hidden />
      {unread > 0 && (
        <span
          aria-hidden
          className="absolute top-1 right-0.5 min-w-4.5 rounded-full bg-ink px-1 text-center text-[11px] leading-4.5 font-semibold text-white"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

export function AccountLink({ className }: { className: string }) {
  const { user } = useSession();
  return (
    <Link href={user ? "/account" : "/login"} className={className}>
      {user ? "Account" : "Login"}
    </Link>
  );
}

/** Login button, or the menu of the account. */
export function UserMenu() {
  const { user, ready } = useSession();
  const logout = useLogout();
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menu.current?.contains(e.target as Node)) {
        menu.current?.removeAttribute("open");
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  if (!user) {
    const entry = ["/login", "/register", "/"].includes(path);
    return (
      <Button
        href={entry ? "/login" : `/login?next=${encodeURIComponent(path)}`}
        className={ready ? "" : "invisible"}
      >
        Login
      </Button>
    );
  }
  const item = "flex min-h-11 w-full items-center rounded-lg px-3 hover:bg-hover";
  return (
    <div className="-mr-3 flex items-center gap-1">
      <BellLink />
      <details ref={menu} className="group relative">
        <summary className="flex h-11 max-w-48 cursor-pointer items-center gap-1.5 rounded-lg px-3 hover:bg-ink/5">
          <span className="truncate">{user.full_name}</span>
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
        </summary>
        <div className="absolute top-full right-0 z-40 mt-2 w-52 rounded-xl bg-white p-1.5 shadow-panel">
          {ACCOUNT_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => menu.current?.removeAttribute("open")}
              className={item}
            >
              {link.name}
            </Link>
          ))}
          <button type="button" onClick={logout} className={`${item} text-left`}>
            Log out
          </button>
        </div>
      </details>
    </div>
  );
}
