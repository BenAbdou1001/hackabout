import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Band, Button } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="content">
        <Band className="flex min-h-[560px] flex-col items-center justify-center pt-28 pb-16 text-center">
          <h1 className="font-display text-page lg:text-hero">Nothing at this address</h1>
          <p className="mt-5 mb-8 max-w-[52ch] text-base md:text-[19px] md:leading-7">
            This page does not exist, or the event was removed. The map has every country with its
            upcoming events.
          </p>
          <Button href="/map" look="secondary">
            Go to the map
          </Button>
        </Band>
      </main>
      <Footer />
    </>
  );
}
