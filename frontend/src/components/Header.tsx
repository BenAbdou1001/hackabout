import Link from "next/link";
import { Menu } from "./Menu";
import { Button, Column } from "./ui";

export const LINKS = [
  { href: "/explore", name: "Explore" },
  { href: "/#map", name: "Map" },
  { href: "/submit", name: "Submit" },
];

export function Header({ onSea = false }: { onSea?: boolean }) {
  return (
    <header className={onSea ? "bg-sea" : "bg-white"}>
      <Column className="flex h-16 items-center gap-8 font-medium md:h-20">
        <Link
          href="/"
          className="mr-auto flex items-center gap-2 font-display text-2xl font-bold tracking-[-0.01em]"
        >
          <span aria-hidden className="size-3.5 rounded-full bg-ink" />
          HackGlobe
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="underline-offset-4 hover:underline">
              {link.name}
            </Link>
          ))}
        </nav>
        <Button href="/login" className="max-md:hidden">
          Login
        </Button>
        <Menu links={[...LINKS, { href: "/login", name: "Login" }]} />
      </Column>
    </header>
  );
}
