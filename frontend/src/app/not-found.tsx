import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Button, Column } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="content">
        <Column className="py-24 md:py-40">
          <h1 className="font-display text-[40px] leading-[1.05] font-bold tracking-[-0.02em] md:text-[72px]">
            Nothing at this address
          </h1>
          <p className="mt-4 max-w-[60ch] text-lg text-soft">
            This page does not exist, or the event was removed. The map has every country with its
            upcoming events.
          </p>
          <Button href="/#map" className="mt-8">
            Go to the map
          </Button>
        </Column>
      </main>
      <Footer />
    </>
  );
}
