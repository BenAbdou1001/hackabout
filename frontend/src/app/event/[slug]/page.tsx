import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BookmarkButton } from "@/components/BookmarkButton";
import { Cards, EventCard } from "@/components/EventCard";
import { Flag } from "@/components/Flag";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { CountryMap } from "@/components/map/CountryMap";
import { logoSize } from "@/components/Posters";
import { ReportButton } from "@/components/ReportButton";
import { TypeTag } from "@/components/TypeTag";
import { Button, Column, pageTitleSize, PartTitle, TEXT_LINK } from "@/components/ui";
import { getCountries, getEvent, getEvents } from "@/lib/api";
import { brandOf } from "@/lib/brands";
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
  toView,
  TYPES,
} from "@/lib/format";
import { readPasses } from "@/lib/passes";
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

type Fact = { label: string; value: string; read?: string };

/** The three facts everyone looks for, even unknown, then what else the organizer said. */
function facts(event: EventDetails): Fact[] {
  const code = event.country?.code ?? null;
  const price = formatPrice(event);
  const { team_min: from, team_max: to } = event;
  const team =
    from && to && from !== to ? `${from} to ${to} people` : `${from ?? to} ${(from ?? to) === 1 ? "person" : "people"}`;
  const time = formatTime(event.starts_at, code);
  const rows: [label: string, value: string | null | undefined | false, read?: string][] = [
    ["Price", price === "Price not specified" ? "Not specified" : price, event.is_free === null ? undefined : "is_free"],
    ["Level", event.level ? LEVELS[event.level] : "Not specified", "level"],
    ["Language", event.language ? formatLanguage(event.language) : "Not specified", "language"],
    ["Starts at", time && `${time}, local time`],
    ["Format", event.format === "hybrid" && FORMATS.hybrid, "format"],
    ["Venue", event.format !== "online" && event.venue, "venue"],
    ["Registration ends", event.registration_deadline && formatLongDates(event.registration_deadline, null, code)],
    ["Team", from || to ? team : null, "team_min"],
    ["Places", event.capacity ? event.capacity.toLocaleString("en-GB") : null, "capacity"],
  ];
  return rows.flatMap(([label, value, read]) => (value ? [{ label, value, read }] : []));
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

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 md:space-y-4">
      <h2 className="font-display text-part-s md:text-part">{title}</h2>
      {children}
    </section>
  );
}

const PROSE = "text-base text-soft break-words whitespace-pre-line md:text-[19px] md:leading-7";

export default async function EventPage({ params }: Props) {
  const event = await find((await params).slug);
  const view = toView(event);
  const { country } = event;
  const online = event.format === "online";
  const [countries, near] = await Promise.all([
    getCountries(),
    country ? getEvents({ country: country.code, page_size: "4" }) : null,
  ]);
  const others = near?.items.filter((e) => e.id !== event.id).slice(0, 3) ?? [];
  const over = isOver(event);
  const site = event.registration_url ?? event.source_url;
  const source = foundOn(event);
  const brand = brandOf(event);
  const logo = brand && logoSize(brand, 34_000, 400);
  const phoneLogo = brand && logoSize(brand, 11_000, 260);
  const passes = readPasses(event.price_includes);
  const audience = formatAudience(event);
  const rows = facts(event);
  // Read by a program on the page of the organizer: worth a second look.
  const toCheck = rows.filter((f) => f.read && event.ai_fields?.includes(f.read) && f.value !== "Not specified");
  const extra = [
    { title: "Prizes", text: event.prizes },
    { title: "Sponsors", text: event.sponsors },
  ].filter((part) => part.text);

  return (
    <>
      <Header />
      <main id="content">
        <div
          className={`relative flex flex-col overflow-hidden lg:min-h-[446px] ${brand ? "" : "on-blue bg-dots text-white"}`}
          style={brand ? { background: brand.plate, color: brand.text } : undefined}
        >
          {brand && logo && phoneLogo ? (
            <div className="grid h-[252px] place-items-center pt-18 lg:absolute lg:inset-y-0 lg:right-[max(48px,calc(50%-672px))] lg:h-auto lg:w-[33.3%] lg:max-w-[480px] lg:pt-[74px]">
              {/* eslint-disable-next-line @next/next/no-img-element -- already at the right size */}
              <img src={`/logos/${brand.logo}`} alt="" {...phoneLogo} className="lg:hidden" />
              {/* eslint-disable-next-line @next/next/no-img-element -- already at the right size */}
              <img src={`/logos/${brand.logo}`} alt="" {...logo} className="hidden h-auto max-w-full lg:block" />
            </div>
          ) : country && !online ? (
            <CountryMap
              code={country.code}
              countries={countries}
              look="blue"
              height={446}
              at={{ x: 1130, y: 238 }}
              room={{ width: 480, height: 330 }}
              city={findCity(country.code, event.city)}
            />
          ) : (
            <div className="relative h-[230px] lg:absolute lg:inset-0 lg:h-auto">
              {/* eslint-disable-next-line @next/next/no-img-element -- an SVG has nothing to optimize */}
              <img
                src="/brand/globe.svg"
                alt=""
                width={1360}
                height={1360}
                className="absolute top-24 left-1/2 w-[640px] max-w-none -translate-x-1/2 rounded-full shadow-globe lg:top-28 lg:left-[78%] lg:w-[760px]"
              />
            </div>
          )}
          <Column className="pointer-events-none relative my-auto pt-5 pb-8 *:pointer-events-auto lg:pt-[130px] lg:pb-14">
            <div className="lg:max-w-[57%]">
              <TypeTag type={event.type} />
              <h1 className={`mt-3 font-display text-balance break-words lg:mt-5 ${pageTitleSize(event.title)}`}>
                {view.cancelled ? <s>{event.title}</s> : event.title}
              </h1>
              <p className="mt-3 flex items-center gap-2.5 text-base lg:mt-5 lg:text-[19px] lg:leading-7">
                <Flag code={view.countryCode} className="w-[26px]" />
                {view.place}
              </p>
              {event.status === "to_confirm" && (
                <p className="mt-4 max-w-[52ch] text-base font-medium">
                  The page that announced this event is gone. Check with the organizer before going.
                </p>
              )}
            </div>
          </Column>
        </div>
        <Column className="grid gap-x-16 gap-y-11 pt-7 md:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(340px,408px)]">
          <aside className="lg:order-last">
            <div className="space-y-4 md:space-y-5 md:rounded-panel md:bg-pale md:p-7 lg:sticky lg:top-28">
              <p className="font-display text-part-s md:text-part">
                {view.cancelled
                  ? "Cancelled"
                  : event.starts_at
                    ? formatLongDates(event.starts_at, event.ends_at, country?.code ?? null)
                    : "Dates not announced yet"}
              </p>
              {over && !view.cancelled && <p className="text-base font-medium">This event is over</p>}
              <dl className="space-y-4 md:space-y-5">
                {rows.map(({ label, value }) => (
                  <div key={label} className="flex justify-between gap-6">
                    <dt className="shrink-0 text-base text-soft">{label}</dt>
                    <dd
                      className={`min-w-0 text-right leading-6 break-words ${value === "Not specified" ? "text-soft" : "font-medium"}`}
                    >
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              {toCheck.length > 0 && (
                <p className="text-sm text-soft">
                  To check on the official site: {toCheck.map((f) => f.label.toLowerCase()).join(", ")}
                </p>
              )}
              {view.registerUrl && (
                <Button href={view.registerUrl} className="w-full">
                  Register
                </Button>
              )}
              <BookmarkButton id={event.id} slug={event.slug} />
              <ReportButton id={event.id} slug={event.slug} />
            </div>
          </aside>
          <div className="min-w-0 space-y-11 md:space-y-12">
            <Part title="About this event">
              <p className={PROSE}>
                {event.description ?? "The organizer has not published a description yet."}
              </p>
              {event.tags.length > 0 && (
                <ul aria-label="Topics" className="flex flex-wrap gap-2">
                  {event.tags.map((tag) => (
                    <li key={tag.slug}>
                      <Link
                        href={`/explore?tags=${tag.slug}`}
                        className="block rounded-full bg-pale px-4 py-2 font-medium transition-colors duration-150 hover:bg-window"
                      >
                        {tag.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Part>
            {passes.length > 0 ? (
              <Part title="Passes">
                <ul className="grid gap-3 sm:grid-cols-2 md:gap-4">
                  {passes.map(({ name, text }) => (
                    <li key={name} className="rounded-card border border-line p-6">
                      <h3 className="text-[17px] leading-6 font-semibold tracking-[-0.01em]">{name}</h3>
                      <p className="mt-2 text-base text-soft">{text}</p>
                    </li>
                  ))}
                </ul>
              </Part>
            ) : (
              event.price_includes && (
                <Part title="What is included">
                  <p className={PROSE}>{event.price_includes}</p>
                </Part>
              )
            )}
            <Part title="Who can attend">
              <p className={PROSE}>
                {audience === "Audience not specified" ? "The organizer does not say" : audience}
              </p>
            </Part>
            {extra.map(({ title, text }) => (
              <Part key={title} title={title}>
                <p className={PROSE}>{text}</p>
              </Part>
            ))}
            <Part title="Organized by">
              <p className={PROSE}>
                {event.organizer_name && event.organizer_id ? (
                  <Link href={`/organizer/${event.organizer_id}`} className="underline-offset-4 hover:underline">
                    {event.organizer_name}
                  </Link>
                ) : (
                  (event.organizer_name ?? "Not specified")
                )}
              </p>
              <div className="flex flex-wrap gap-x-8">
                {site && (
                  <a href={site} target="_blank" rel="noopener noreferrer" className={`${TEXT_LINK} py-2`}>
                    Official site
                  </a>
                )}
                {source && (
                  <a href={source.url} target="_blank" rel="noopener noreferrer" className={`${TEXT_LINK} py-2`}>
                    Found on {source.name}
                  </a>
                )}
              </div>
            </Part>
          </div>
        </Column>
        <Column className="pt-16 pb-14 md:pt-22 md:pb-24">
          {country && others.length > 0 && (
            <>
              <PartTitle
                link={{
                  href: `/country/${country.code.toLowerCase()}`,
                  name: `See all events in ${country.name}`,
                }}
              >
                Also in {country.name}
              </PartTitle>
              <Cards>
                {others.map((e) => (
                  <EventCard key={e.id} event={toView(e)} />
                ))}
              </Cards>
            </>
          )}
        </Column>
      </main>
      <Footer />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredData(event) }}
      />
    </>
  );
}
