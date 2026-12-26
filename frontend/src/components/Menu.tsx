"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { useSession } from "./Session";
import { ACCOUNT_LINKS, BellLink, useLogout } from "./UserMenu";

export function Menu({ links }: { links: { href: string; name: string }[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  const { user } = useSession();
  const logout = useLogout();
  const all = [...links, ...(user ? ACCOUNT_LINKS : [{ href: "/login", name: "Log in" }])];
  return (
    <div className="flex items-center gap-1 md:hidden">
      {user && <BellLink />}
      <button
        type="button"
        aria-label="Open the menu"
        onClick={() => dialog.current?.showModal()}
        className="grid size-11 place-items-center rounded-full"
      >
        <svg width={24} height={24} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <path d="M4 8h16M4 16h16" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        aria-label="Menu"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="mr-0 ml-auto h-dvh max-h-none w-72 max-w-[85vw] translate-x-full bg-white transition-[translate,display,overlay] transition-discrete duration-250 ease-out backdrop:bg-ink/40 open:translate-x-0 starting:open:translate-x-full"
      >
        <div className="flex h-full flex-col p-4">
          <button
            type="button"
            aria-label="Close the menu"
            onClick={close}
            className="mb-4 grid size-11 place-items-center self-end"
          >
            <X size={24} strokeWidth={1.75} />
          </button>
          <nav aria-label="Main" className="flex flex-col">
            {all.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={close}
                className="px-3 py-2.5 font-display text-part-s"
              >
                {link.name}
              </Link>
            ))}
            {user && (
              <button
                type="button"
                onClick={() => {
                  close();
                  void logout();
                }}
                className="px-3 py-2.5 text-left font-display text-part-s"
              >
                Log out
              </button>
            )}
          </nav>
        </div>
      </dialog>
    </div>
  );
}
