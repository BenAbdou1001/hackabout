import { Button } from "./ui";

/** The blue horizon that closes every page. */
export function Footer() {
  return (
    <footer className="on-blue relative h-[400px] overflow-hidden text-center text-white md:h-[460px]">
      <div
        aria-hidden
        className="absolute top-[30px] left-1/2 size-[1280px] -translate-x-1/2 rounded-full bg-blue md:top-10 md:size-[max(4000px,278vw)]"
      />
      <div className="relative flex flex-col items-center gap-5 px-5 pt-[110px] md:gap-6 md:pt-[150px]">
        <h2 className="max-w-[300px] font-display text-[40px] leading-[44px] tracking-[-0.035em] md:max-w-none md:text-[clamp(56px,5vw,72px)] md:leading-[78px]">
          Know an event we missed?
        </h2>
        <Button href="/submit" look="secondary">
          Submit an event
        </Button>
        <p className="font-medium">Powered by The Base</p>
        <p className="text-sm text-pale">
          Maps: Natural Earth. Cities:{" "}
          <a
            href="https://www.geonames.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline-offset-4 hover:underline"
          >
            GeoNames
          </a>
          , CC BY 4.0.{" "}
          <a
            href="https://github.com/obyacine/hackabout"
            target="_blank"
            rel="noopener noreferrer"
            className="underline-offset-4 hover:underline"
          >
            Source code
          </a>
          , AGPL-3.0
        </p>
      </div>
    </footer>
  );
}
