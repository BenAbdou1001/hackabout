import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BookmarkButton } from "@/components/BookmarkButton";
import { EventRow, Rows } from "@/components/EventRow";
import { Footer } from "@/components/Footer";
import { HeroMap } from "@/components/map/HeroMap";
import { PageHero } from "@/components/PageHero";
import { ReportButton } from "@/components/ReportButton";
import { Button, Column, SectionTitle } from "@/components/ui";
import { getCountries, getEvent, getEvents } from "@/lib/api";
import { findCity } from "@/lib/cities";
import { FORMATS, LEVELS } from "@/lib/filters";
import {
  formatAudience,
  formatLongDates,
  formatPlace,
  formatPrice,
  formatTime,
  foundOn,
  isOver,
  plural,
  toView,
  TYPES,
} from "@/lib/format";
import type { EventDetails } from "@/lib/types";

type Props = { params: Promise<{ slug: string }> };

const find = cache(async (slug: string): Promise<EventDetails> => {
  const event = await getEvent(slug);
  if (!event) notFound();
  return event;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await find((await params).slug);
  const summary = `${TYPES[event.type] ?? "Event"} ${formatPlace(event)}, ${formatLongDates(event.starts_at, event.ends_at, event.country?.code ?? null)}.`;
  return {
    title: event.title,
    description: `${summary} ${event.description ?? ""}`.slice(0, 200),
    alternates: { canonical: `/event/${event.slug}` },
    openGraph: { title: event.title, description: summary },
  };
}

const LANGUAGES = new Intl.DisplayNames("en", { type: "language" });

function formatLanguage(language: string): string {
  return language
    .split(/\s*[,/]\s*/)
    .map((part) => {
      if (!/^[a-z]{2}$/i.test(part)) return part;
      try {
        return LANGUAGES.of(part.toLowerCase()) ?? part;
      } catch {
        return part;
      }
    })
    .join(", ");
}

type Fact = { label: string; value: React.ReactNode; note?: string; read?: string[] };

function facts(event: EventDetails): Fact[] {
  const code = event.country?.code ?? null;
  const time = formatTime(event.starts_at, code);
  const online = event.format === "online";
  const place = [event.venue, event.city, event.country?.name]
    .filter((part, i, all) => part && all.indexOf(part) === i)
    .join(", ");
  const known = <T,>(value: T | null | undefined | "") => value || undefined;
  const price = formatPrice(event);
  const audience = formatAudience(event);
  const team = event.team_min || event.team_max;
  return [
    {
      label: "Dates",
      value: known(event.starts_at && formatLongDates(event.starts_at, event.ends_at, code)),
      note: time ? `Starts at ${time}, local time` : undefined,
    },
    {
      label: "Registration ends",
      value: known(
        event.registration_deadline && formatLongDates(event.registration_deadline, null, code),
      ),
    },
    {
      label: "Place",
      value: online ? "Online" : known(place),
      note: event.format === "hybrid" ? FORMATS.hybrid : undefined,
      read: ["venue", "city", "format"],
    },
    {
      label: "Price",
      value: price === "Price not specified" ? undefined : price,
      note: event.price_includes ?? undefined,
      read: ["is_free", "price", "price_includes"],
    },
    {
      label: "Who can attend",
      value: audience === "Audience not specified" ? undefined : audience,
      read: ["open_to_all", "eligibility"],
    },
    ...(team
      ? [
          {
            label: "Team size",
            value:
              event.team_min && event.team_max && event.team_min !== event.team_max
                ? `${event.team_min} to ${event.team_max} people`
                : plural(team, "person").replace("persons", "people"),
            read: ["team_min", "team_max"],
          },
        ]
      : []),
    { label: "Level", value: known(event.level && LEVELS[event.level]), read: ["level"] },
    {
      label: "Places",
      value: known(event.capacity && event.capacity.toLocaleString("en-GB")),
      read: ["capacity"],
    },
    {
      label: "Language",
      value: known(event.language && formatLanguage(event.language)),
      read: ["language"],
    },
  ];
}

/** Lets search engines show the event with its date and place. */
function structuredData(event: EventDetails): string {
  const online = event.format === "online";
  const data = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.description ?? undefined,
    startDate: event.starts_at ?? undefined,
    endDate: event.ends_at ?? undefined,
    eventStatus: `https://schema.org/${event.status === "cancelled" ? "EventCancelled" : "EventScheduled"}`,
    eventAttendanceMode: `https://schema.org/${online ? "Online" : event.format === "hybrid" ? "Mixed" : "Offline"}EventAttendanceMode`,
    isAccessibleForFree: event.is_free ?? undefined,
    organizer: event.organizer_name
      ? { "@type": "Organization", name: event.organizer_name, url: event.organizer_url ?? undefined }
      : undefined,
    location: online
      ? { "@type": "VirtualLocation", url: event.registration_url ?? event.source_url ?? undefined }
      : {
          "@type": "Place",
          name: event.venue ?? event.city ?? event.country?.name,
          address: {
            "@type": "PostalAddress",
            addressLocality: event.city ?? undefined,
            addressCountry: event.country?.code,
          },
        },
  };
  // "<" could close the script tag: descriptions come from other sites.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function titleSize(title: string): string {
  if (title.length <= 34) return "md:text-[56px] lg:text-[72px]";
  if (title.length <= 80) return "md:text-[48px]";
  return "md:text-[34px]";
}

export default async function EventPage({ params }: Props) {
  const event = await find((await params).slug);
  const view = toView(event);
  const { country } = event;
  const online = event.format === "online";
  const [countries, near] = await Promise.all([
    getCountries(),
    country ? getEvents({ country: country.code, page_size: "3" }) : null,
  ]);
  const others = near?.items.filter((e) => e.id !== event.id).slice(0, 2) ?? [];
  const over = isOver(event);
  const site = event.registration_url ?? event.source_url;
  const source = foundOn(event);
  const extra = [
    { title: "Prizes", text: event.prizes },
    { title: "Sponsors", text: event.sponsors },
  ].filter((part) => part.text);

  return (
    <>
      <PageHero
        back={
          country
            ? { href: `/country/${country.code.toLowerCase()}`, name: country.name }
            : { href: "/explore", name: "All events" }
        }
        map={
          <HeroMap
            code={online ? null : (country?.code ?? null)}
            countries={countries}
            lifted={!view.cancelled}
            city={findCity(country?.code ?? null, event.city)}
            at={0.72}
          />
        }
      >
        <h1
          className={`font-display text-[36px] leading-[1.04] font-bold tracking-[-0.02em] text-balance break-words ${titleSize(event.title)}`}
        >
          {view.cancelled ? <s>{event.title}</s> : event.title}
        </h1>
        <p className="mt-5 text-lg">
          {view.what}
          <br />
          {view.cancelled ? (
            <strong>Cancelled</strong>
          ) : (
            formatLongDates(event.starts_at, event.ends_at, country?.code ?? null)
          )}
        </p>
        {event.status === "to_confirm" && (
          <p className="mt-3 max-w-[52ch] font-medium">
            The page that announced this event is gone. Check with the organizer before going.
          </p>
        )}
        {over && !view.cancelled && <p className="mt-3 font-medium">This event is over.</p>}
        <div className="mt-8 flex flex-wrap gap-2">
          {view.registerUrl && <Button href={view.registerUrl}>Register</Button>}
          <BookmarkButton id={event.id} slug={event.slug} />
        </div>
      </PageHero>
      <main id="content">
        <Column className="grid gap-x-18 gap-y-14 py-16 md:py-24 lg:grid-cols-2">
          <dl className="self-start border-t border-ink">
            {facts(event).map(({ label, value, note, read }) => (
              <div
                key={label}
                className="grid grid-cols-[120px_1fr] gap-x-4 border-b border-line py-4 md:grid-cols-[184px_1fr]"
              >
                <dt className="text-soft">{label}</dt>
                <dd className="min-w-0 break-words">
                  {value ? (
                    <span className="font-semibold">{value}</span>
                  ) : (
                    <span className="text-soft">Not specified</span>
                  )}
                  {note && <span className="block text-soft">{note}</span>}
                  {value && read?.some((field) => event.ai_fields?.includes(field)) && (
                    <span className="block text-[13px] text-soft">Check on the official site</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <div className="min-w-0">
            <h2 className="mb-6 font-display text-[34px] leading-[1.1] font-bold tracking-[-0.02em] md:text-[48px]">
              About this event
            </h2>
            <p className="max-w-[65ch] text-lg leading-relaxed break-words whitespace-pre-line">
              {event.description ?? "The organizer has not published a description yet."}
            </p>
            {extra.map(({ title, text }) => (
              <div key={title} className="mt-8">
                <h3 className="font-display text-2xl font-bold tracking-[-0.01em]">{title}</h3>
                <p className="mt-1 max-w-[65ch] break-words whitespace-pre-line">{text}</p>
              </div>
            ))}
            {event.organizer_name && (
              <p className="mt-8 text-soft">
                Organized by{" "}
                {event.organizer_id ? (
                  <Link
                    href={`/organizer/${event.organizer_id}`}
                    className="text-ink underline underline-offset-4"
                  >
                    {event.organizer_name}
                  </Link>
                ) : (
                  event.organizer_name
                )}
              </p>
            )}
            {event.tags.length > 0 && (
              <p className="mt-2 text-soft">
                Topics:{" "}
                {event.tags.map((tag, i) => (
                  <span key={tag.slug}>
                    {i > 0 && ", "}
                    <Link
                      href={`/explore?tags=${tag.slug}`}
                      className="text-ink underline underline-offset-4"
                    >
                      {tag.name}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-x-8 font-medium">
              {site && (
                <a
                  href={site}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center gap-2 underline underline-offset-4"
                >
                  Official site
                  <ExternalLink size={16} strokeWidth={1.75} aria-hidden />
                </a>
              )}
              <ReportButton id={event.id} slug={event.slug} />
            </div>
            {source && (
              <p className="mt-2 text-soft">
                Found on{" "}
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-ink underline underline-offset-4"
                >
                  {source.name}
                </a>
              </p>
            )}
          </div>
        </Column>
        {country && others.length > 0 && (
          <section className="bg-sea py-16 md:py-24">
            <Column>
              <SectionTitle>Also in {country.name}</SectionTitle>
              <Rows>
                {others.map((e) => (
                  <EventRow key={e.id} event={toView(e)} lead="date" />
                ))}
              </Rows>
              <Button
                href={`/country/${country.code.toLowerCase()}`}
                className="mt-10 max-w-full md:mt-14"
              >
                See all events in {country.name}
              </Button>
            </Column>
          </section>
        )}
      </main>
      <Footer />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredData(event) }}
      />
    </>
  );
}
