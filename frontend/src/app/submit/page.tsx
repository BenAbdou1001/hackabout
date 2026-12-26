import type { Metadata } from "next";
import { connection } from "next/server";
import { SubmitEvent } from "@/components/account/EventForm";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Band, Column, pageTitleSize } from "@/components/ui";
import { SITE_NAME } from "@/lib/brand";
import { getCountryOptions, getTags } from "@/lib/api";

export const metadata: Metadata = {
  title: "Submit an event",
  description: `Add your hackathon, conference, meetup or CTF to ${SITE_NAME}. It is free.`,
};

export default async function SubmitPage() {
  // Rendered on request: the API is not reachable while the site is being built.
  await connection();
  const [countries, tags] = await Promise.all([getCountryOptions(), getTags()]);
  return (
    <>
      <Header current="/submit" />
      <main id="content">
        <Band className="pt-[100px] pb-8 md:pt-[136px] md:pb-15">
          <h1 className={`font-display ${pageTitleSize("Submit an event")}`}>Submit an event</h1>
          <p className="mt-4 text-base md:mt-7 md:text-[19px] md:leading-7">
            Leave empty what you do not know yet. The page will say so, and you can complete it later
          </p>
        </Band>
        <Column className="min-h-[60vh] pb-14 md:pb-24">
          <SubmitEvent countries={countries} tags={tags} />
        </Column>
      </main>
      <Footer />
    </>
  );
}
