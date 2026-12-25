import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { EventRow, Rows } from "@/components/EventRow";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Button, Column, PageTitle, SectionTitle } from "@/components/ui";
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
        <Column className="pt-10 pb-16 md:pt-16 md:pb-28">
          <PageTitle>{organizer.name}</PageTitle>
          {country && <p className="mt-3 text-lg text-soft">{country.name}</p>}
          {organizer.description && (
            <p className="mt-6 max-w-[65ch] text-lg break-words whitespace-pre-line">
              {organizer.description}
            </p>
          )}
          {organizer.website && (
            <Button href={organizer.website} look="secondary" className="mt-8">
              Website
            </Button>
          )}
          <div className="h-16 md:h-24" />
          <SectionTitle>Upcoming events</SectionTitle>
          {items.length ? (
            <Rows>
              {items.map((event) => (
                <EventRow key={event.id} event={toView(event)} />
              ))}
            </Rows>
          ) : (
            <p className="text-soft">No upcoming events for now.</p>
          )}
        </Column>
      </main>
      <Footer />
    </>
  );
}
