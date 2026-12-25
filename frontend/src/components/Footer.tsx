import Link from "next/link";
import { LINKS } from "./Header";
import { Button, Column } from "./ui";
import { AccountLink } from "./UserMenu";

function MissingPiece({ className }: { className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize
    <img
      src="/map/footer/americas"
      alt=""
      width={1040}
      height={520}
      loading="lazy"
      className={className}
    />
  );
}

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-night text-white">
      <MissingPiece className="absolute top-0 right-0 hidden h-[520px] w-[1040px] wide:block" />
      <Column className="relative flex flex-col pt-16 pb-8 wide:h-[520px] wide:pt-18 wide:pb-10">
        <h2 className="font-display text-[44px] leading-none font-bold tracking-[-0.02em] md:text-[64px] 2xl:text-[72px]">
          Know an event
          <br />
          we missed?
        </h2>
        <Button href="/submit" look="inverse" className="mt-8 self-start">
          Submit an event
        </Button>
        <MissingPiece className="mt-10 -ml-4 h-auto w-[calc(100%+2rem)] max-w-none wide:hidden" />
        <nav aria-label="Footer" className="mt-10 flex flex-wrap gap-x-8 font-medium wide:mt-auto">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="py-2.5 underline-offset-4 hover:underline"
            >
              {link.name}
            </Link>
          ))}
          <AccountLink className="py-2.5 underline-offset-4 hover:underline" />
        </nav>
        <p className="mt-4 text-[13px] text-white/70">
          Maps: Natural Earth. Cities:{" "}
          <a
            href="https://www.geonames.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4"
          >
            GeoNames
          </a>
          , CC BY 4.0.
        </p>
      </Column>
    </footer>
  );
}
