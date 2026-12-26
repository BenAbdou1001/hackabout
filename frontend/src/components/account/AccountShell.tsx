import Link from "next/link";
import { Footer } from "../Footer";
import { Header } from "../Header";
import { Column } from "../ui";

const TABS = [
  { href: "/bookmarks", name: "Bookmarks" },
  { href: "/notifications", name: "Notifications" },
  { href: "/my-events", name: "My events" },
  { href: "/account", name: "Account" },
];

export function AccountShell({
  title,
  current,
  children,
}: {
  title: string;
  current?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <Header current={current} />
      <main id="content">
        <Column className="min-h-[60vh] pt-28 pb-14 md:pt-34 md:pb-24">
          <nav aria-label="Account" className="mb-6 flex flex-wrap gap-2 font-medium md:mb-8">
            {TABS.map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={tab.href === current ? "page" : undefined}
                className="flex h-11 items-center rounded-full bg-pale px-[18px] transition-colors duration-150 hover:bg-window aria-[current=page]:bg-ink aria-[current=page]:text-white"
              >
                {tab.name}
              </Link>
            ))}
          </nav>
          <h1 className="font-display text-[42px] leading-[44px] tracking-[-0.03em] md:text-page">{title}</h1>
          <div className="mt-8 md:mt-12">{children}</div>
        </Column>
      </main>
      <Footer />
    </>
  );
}
