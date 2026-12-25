import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Header } from "./Header";
import { Column } from "./ui";

/** Header of the country and event pages: the text on the left, the map on the right. */
export function PageHero({
  back,
  map,
  children,
}: {
  back: { href: string; name: string };
  map: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <Header onSea />
      <div className="relative bg-sea">
        {map}
        <Column className="pointer-events-none relative flex flex-col pt-6 pb-12 *:pointer-events-auto *:self-start lg:min-h-[720px] lg:pb-16">
          <Link
            href={back.href}
            className="flex min-h-11 items-center gap-2 font-medium underline-offset-4 hover:underline lg:mt-2"
          >
            <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
            {back.name}
          </Link>
          <div className="mt-4 w-full min-w-0 lg:my-auto lg:max-w-[46%]">{children}</div>
        </Column>
      </div>
    </>
  );
}
