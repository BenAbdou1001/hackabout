import Link from "next/link";
import { Footer } from "../Footer";
import { Header } from "../Header";
import { Column, PageTitle } from "../ui";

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
        <Column className="min-h-[60vh] pt-6 pb-16 md:pt-10 md:pb-28">
          <nav aria-label="Account" className="mb-8 flex flex-wrap gap-x-6 font-medium md:mb-12">
            {TABS.map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={tab.href === current ? "page" : undefined}
                className="flex min-h-11 items-center underline-offset-4 hover:underline aria-[current=page]:underline"
              >
                {tab.name}
              </Link>
            ))}
          </nav>
          <PageTitle>{title}</PageTitle>
          <div className="mt-8 md:mt-12">{children}</div>
        </Column>
      </main>
      <Footer />
    </>
  );
}
