import { CalendarClock, Trophy } from "lucide-react";
import Link from "next/link";
import { timeLeft, type HackathonView } from "@/lib/hackathons";
import { Flag } from "./Flag";
import { Button, Column } from "./ui";

const TYPE = "/explore?type=hackathon";

function Card({ event }: { event: HackathonView }) {
  const soon = event.left !== null && event.left <= 7;
  return (
    <li className="relative flex w-[290px] shrink-0 snap-start flex-col rounded-poster border border-line bg-white p-5 transition-colors duration-150 hover:border-field xl:w-auto">
      <div className="flex items-start justify-between gap-3">
        <p className="font-display text-[30px] leading-9 tracking-[-0.03em] whitespace-nowrap text-blue">{event.days}</p>
        <Flag code={event.countryCode} className="w-12" />
      </div>
      <h3 className="mt-4 line-clamp-2 min-h-12 text-lg leading-6 font-semibold tracking-[-0.01em] break-words">
        <Link href={`/event/${event.slug}`} className="after:absolute after:inset-0 after:rounded-poster">
          {event.title}
        </Link>
      </h3>
      <p className="mt-1 truncate text-soft">
        {event.place}
        {event.cost && `, ${event.cost.toLowerCase()}`}
      </p>
      <dl className="mt-5 flex flex-1 flex-col gap-2.5 border-t border-line pt-4 text-sm leading-5">
        <div className="flex gap-2.5">
          <dt className="shrink-0 text-soft">
            <CalendarClock size={18} strokeWidth={1.75} aria-hidden className="mt-px" />
            <span className="sr-only">Registration</span>
          </dt>
          <dd className={event.deadline ? "font-medium" : "text-soft"}>
            {event.deadline ? `Register by ${event.deadline}` : "Deadline not specified"}
            {soon && <span className="text-blue">, {timeLeft(event.left!)}</span>}
          </dd>
        </div>
        {event.prizes && (
          <div className="flex gap-2.5">
            <dt className="shrink-0 text-soft">
              <Trophy size={18} strokeWidth={1.75} aria-hidden className="mt-px" />
              <span className="sr-only">Prizes</span>
            </dt>
            <dd className="line-clamp-2 min-w-0 break-words">{event.prizes}</dd>
          </div>
        )}
      </dl>
    </li>
  );
}

/** First thing after the globe: the ones still open, with what a student needs to decide. */
export function Hackathons({ events, total }: { events: HackathonView[]; total: number }) {
  if (events.length === 0) return null;
  return (
    <section className="pt-16 md:pt-28">
      <Column>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 md:mb-10">
          <h2 className="font-display text-page-s md:text-page">Next hackathons</h2>
          <Button href={TYPE} look="secondary" className="max-md:hidden">
            See all {total.toLocaleString("en-GB")} hackathons
          </Button>
        </div>
        <ul className="flex gap-3 max-xl:-mx-5 max-xl:snap-x max-xl:scroll-px-5 max-xl:overflow-x-auto max-xl:px-5 max-xl:[scrollbar-width:none] md:max-xl:-mx-8 md:max-xl:scroll-px-8 md:max-xl:px-8 xl:grid xl:grid-cols-4 xl:gap-4">
          {events.map((event) => (
            <Card key={event.slug} event={event} />
          ))}
        </ul>
        <Button href={TYPE} look="secondary" className="mt-5 w-full md:hidden">
          See all {total.toLocaleString("en-GB")} hackathons
        </Button>
      </Column>
    </section>
  );
}
