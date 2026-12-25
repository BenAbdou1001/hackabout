import type { Metadata } from "next";
import { connection } from "next/server";
import { SubmitEvent } from "@/components/account/EventForm";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Column, PageTitle } from "@/components/ui";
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
        <Column className="min-h-[60vh] pt-10 pb-16 md:pt-16 md:pb-28">
          <PageTitle>Submit an event</PageTitle>
          <p className="mt-4 mb-10 max-w-[60ch] text-lg text-soft md:mb-14">
            Leave empty what you do not know yet: the page will say so, and you can complete it
            later.
          </p>
          <SubmitEvent countries={countries} tags={tags} />
        </Column>
      </main>
      <Footer />
    </>
  );
}
