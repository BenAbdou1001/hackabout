import Link from "next/link";
import { Logo } from "./Logo";
import { Menu } from "./Menu";
import { Column } from "./ui";
import { UserMenu } from "./UserMenu";

export const LINKS = [
  { href: "/explore", name: "Explore" },
  { href: "/#map", name: "Map" },
  { href: "/submit", name: "Submit" },
];

export function Header({ onSea = false, current }: { onSea?: boolean; current?: string }) {
  return (
    <header className={`relative z-40 ${onSea ? "bg-sea" : "bg-white"}`}>
      <Column className="flex h-16 items-center gap-8 font-medium md:h-20">
        <Logo className="mr-auto" />
        <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.href === current ? "page" : undefined}
              className="underline-offset-4 hover:underline aria-[current=page]:underline"
            >
              {link.name}
            </Link>
          ))}
        </nav>
        <div className="max-md:hidden">
          <UserMenu />
        </div>
        <Menu links={LINKS} />
      </Column>
    </header>
  );
}
