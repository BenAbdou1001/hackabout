import Link from "next/link";
import { Logo } from "./Logo";
import { Menu } from "./Menu";
import { UserMenu } from "./UserMenu";

export const LINKS = [
  { href: "/explore", name: "Explore" },
  { href: "/map", name: "Map" },
  { href: "/submit", name: "Submit" },
];

/** The menu floats over the page and stays there while it scrolls. */
export function Header({ current }: { current?: string }) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-4 z-40 flex justify-center px-5 md:top-6">
      <div className="pointer-events-auto flex w-full items-center gap-1 rounded-[40px] border border-white/55 bg-white/50 py-[5px] pr-2 pl-4 shadow-nav backdrop-blur-xl md:w-auto md:py-2 md:pl-[18px]">
        <Logo className="mr-auto md:pr-3.5" />
        <nav aria-label="Main" className="hidden gap-1 md:flex">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.href === current ? "page" : undefined}
              className="rounded-full px-4 py-[11px] font-medium transition-colors duration-150 hover:bg-white/40 aria-[current=page]:bg-white/60"
            >
              {link.name}
            </Link>
          ))}
        </nav>
        <div className="max-md:hidden">
          <UserMenu />
        </div>
        <Menu links={LINKS} />
      </div>
    </header>
  );
}
