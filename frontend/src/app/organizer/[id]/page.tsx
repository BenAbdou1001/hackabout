import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Cards, EventCard } from "@/components/EventCard";
import { Flag } from "@/components/Flag";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Button, Column, pageTitleSize, PartTitle } from "@/components/ui";
import { getCountries, getEvents, getOrganizer } from "@/lib/api";
import { toView } from "@/lib/format";

type Props = { params: Promise<{ id: string }> };

const find = cache(async (id: string) => {
  const organizer = /^[0-9a-f-]{36}$/i.test(id) ? await getOrganizer(id) : null;
  if (!organizer) notFound();
  return organizer;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name, description } = await find((await params).id);
  return { title: name, description: description?.slice(0, 200) ?? `Tech events by ${name}` };
}

export default async function OrganizerPage({ params }: Props) {
  const organizer = await find((await params).id);
  const [countries, { items }] = await Promise.all([
    getCountries(),
    getEvents({ organizer: organizer.id, page_size: "50" }),
  ]);
  const country = countries.find((c) => c.code === organizer.country_code);
  return (
    <>
      <Header />
      <main id="content">
        <div className="bg-pale">
          <Column className="pt-28 pb-10 md:pt-[150px] md:pb-15">
            <h1 className={`font-display break-words ${pageTitleSize(organizer.name)}`}>{organizer.name}</h1>
            {country && (
              <p className="mt-4 flex items-center gap-2.5 text-[19px] leading-7 text-soft">
                <Flag code={country.code} className="w-[26px]" />
                {country.name}
              </p>
            )}
            {organizer.description && (
              <p className="mt-5 max-w-[65ch] text-base break-words whitespace-pre-line text-soft md:text-[19px] md:leading-7">
                {organizer.description}
              </p>
            )}
            {organizer.website && (
              <Button href={organizer.website} look="secondary" className="mt-6">
                Website
              </Button>
            )}
          </Column>
        </div>
        <Column className="min-h-80 pt-12 pb-14 md:pt-16 md:pb-24">
          <PartTitle>Upcoming events</PartTitle>
          {items.length ? (
            <Cards>
              {items.map((event) => (
                <EventCard key={event.id} event={toView(event)} />
              ))}
            </Cards>
          ) : (
            <p className="text-base text-soft">No upcoming events for now</p>
          )}
        </Column>
      </main>
      <Footer />
    </>
  );
}
