"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiError } from "@/lib/client";
import { FORMATS, LEVELS, type Option } from "@/lib/filters";
import { TYPES, zonesOf } from "@/lib/format";
import { changes, toFormValues, toPayload, type FormValues } from "@/lib/submission";
import type { MyEvent, Organizer, Tag, User } from "@/lib/types";
import { Message, Select, TextArea, TextField } from "../fields";
import { ActionButton, Button } from "../ui";
import { Load, Private } from "./Private";
import { useForm } from "./useForm";

const list = (names: Record<string, string>): Option[] =>
  Object.entries(names).map(([value, label]) => ({ value, label }));

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-y-6 border-b border-line py-10 md:py-12 lg:grid-cols-[408px_minmax(0,720px)]">
      <legend className="sr-only">{title}</legend>
      <h2
        aria-hidden
        className="font-display text-sub"
      >
        {title}
      </h2>
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-6 sm:*:col-span-3">{children}</div>
    </fieldset>
  );
}

const WIDE = "sm:col-span-6!";
const THIRD = "sm:col-span-2!";

type Props = { countries: Option[]; tags: Tag[] };

/** Fields of an event. `event` is missing for a new one. */
export function EventForm({
  countries,
  tags,
  event,
  organizer,
  country = "",
  onSaved,
}: Props & {
  event?: MyEvent;
  organizer: Organizer | null;
  /** Country proposed for a new event. */
  country?: string;
  onSaved: (event: MyEvent) => void;
}) {
  const form = useForm();
  const [browserZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const zonesFor = (code: string) => {
    const zones = zonesOf(code || null);
    return zones.length ? zones : [browserZone];
  };
  const [initial] = useState<FormValues>(() =>
    event
      ? toFormValues(event, zonesFor(event.country?.code ?? "")[0]!)
      : { country_code: country, format: "onsite" },
  );
  const [place, setPlace] = useState(initial.country_code ?? "");
  const [format, setFormat] = useState(initial.format ?? "");
  const [cost, setCost] = useState(initial.cost ?? "");
  const [audience, setAudience] = useState(initial.audience ?? "");
  const online = format === "online";
  const zones = zonesFor(online ? "" : place);
  const text = (name: string) => ({
    name,
    defaultValue: initial[name] ?? "",
    error: form.fields[name],
  });

  const submit = form.onSubmit(async (values, element) => {
    const chosen = new FormData(element).getAll("tags").map(String);
    const zone = values.zone || zones[0]!;
    const payload = toPayload(values, chosen, zone);
    if (!event) {
      if (values.club) {
        await api("/me/organizer", "PUT", {
          name: values.club,
          website: values.club_website || null,
          description: organizer?.description ?? null,
          country_code: organizer?.country_code ?? payload.country_code ?? null,
        }).catch((error) => {
          // Same field names as the event: say which form is refused.
          if (error instanceof ApiError && error.status === 422) {
            throw new ApiError(422, "Check the name and the website of the organizer.");
          }
          throw error;
        });
      }
      onSaved(await api<MyEvent>("/me/events", "POST", payload));
      return;
    }
    const start = zonesFor(event.country?.code ?? "")[0]!;
    const before = toPayload(initial, event.tags.map((t) => t.slug), start);
    const changed = changes(before, payload);
    if (Object.keys(changed).length === 0) return "Nothing changed.";
    onSaved(await api<MyEvent>(`/me/events/${event.id}`, "PATCH", changed));
  });

  return (
    <form onSubmit={submit}>
      <Part title="The event">
        <TextField label="Name" {...text("title")} className={WIDE} minLength={3} maxLength={300} required />
        <Select label="Type" {...text("type")} options={list(TYPES)} empty="Choose a type" required />
        <Select
          label="Format"
          {...text("format")}
          value={format}
          defaultValue={undefined}
          onChange={(e) => setFormat(e.target.value)}
          options={list(FORMATS)}
          required
        />
        <TextArea
          label="Description"
          {...text("description")}
          className={WIDE}
          rows={7}
          maxLength={20000}
          hint="What happens there, for whom, and what people should bring"
        />
        <TextField
          label="Registration link"
          {...text("registration_url")}
          className={WIDE}
          type="url"
          placeholder="https://"
          maxLength={2000}
        />
      </Part>
      <Part title="Where">
        {online ? (
          <p className={`${WIDE} text-soft`}>Online: no country or city needed.</p>
        ) : (
          <>
            <Select
              label="Country"
              {...text("country_code")}
              value={place}
              defaultValue={undefined}
              onChange={(e) => setPlace(e.target.value)}
              options={countries}
              empty="Choose a country"
              required
            />
            <TextField label="City" {...text("city")} maxLength={120} />
            <TextField
              label="Place"
              {...text("venue")}
              className={WIDE}
              maxLength={300}
              placeholder="Building, room, address"
            />
          </>
        )}
      </Part>
      <Part title="When">
        <TextField
          label="First day"
          {...text("start_day")}
          error={form.fields.starts_at}
          type="date"
          required
        />
        <TextField label="Start time" {...text("start_time")} type="time" />
        <TextField label="Last day" {...text("end_day")} error={form.fields.ends_at} type="date" />
        <TextField label="End time" {...text("end_time")} type="time" />
        <TextField
          label="Registration ends on"
          {...text("deadline_day")}
          error={form.fields.registration_deadline}
          type="date"
        />
        <TextField label="At" {...text("deadline_time")} type="time" />
        {zones.length > 1 ? (
          <Select
            key={place}
            label="Time zone"
            name="zone"
            className={WIDE}
            options={zones.map((z) => ({ value: z, label: z.replaceAll("_", " ") }))}
            required
          />
        ) : (
          <p className={`${WIDE} text-[13px] text-soft`}>
            Times are those of {zones[0]!.split("/").pop()!.replaceAll("_", " ")}.
          </p>
        )}
      </Part>
      <Part title="Price">
        <Select
          label="Price"
          name="cost"
          value={cost}
          onChange={(e) => setCost(e.target.value)}
          options={[
            { value: "free", label: "Free" },
            { value: "paid", label: "Paid" },
          ]}
          empty="Not specified"
          className={WIDE}
        />
        {cost === "paid" && (
          <>
            <TextField label="Amount" {...text("price")} type="number" min={0} step="0.01" />
            <TextField
              label="Currency"
              {...text("currency")}
              pattern="[A-Za-z]{3}"
              maxLength={3}
              placeholder="EUR"
              title="Three letters, for example EUR, USD or DZD"
            />
            <TextField
              label="What it includes"
              {...text("price_includes")}
              className={WIDE}
              maxLength={2000}
            />
          </>
        )}
      </Part>
      <Part title="Who can attend">
        <Select
          label="Who can attend"
          name="audience"
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          options={[
            { value: "everyone", label: "Open to everyone" },
            { value: "restricted", label: "Only some people" },
          ]}
          empty="Not specified"
          className={WIDE}
        />
        {audience === "restricted" && (
          <TextField
            label="Who exactly"
            {...text("eligibility")}
            className={WIDE}
            maxLength={1000}
            placeholder="High school students"
          />
        )}
        <Select label="Level" {...text("level")} options={list(LEVELS)} empty="Not specified" />
        <TextField label="Language" {...text("language")} maxLength={50} placeholder="English" />
        <TextField label="Number of places" {...text("capacity")} className={THIRD} type="number" min={1} max={1000000} />
          <TextField label="Team, from" {...text("team_min")} className={THIRD} type="number" min={1} max={100} />
          <TextField label="Team, to" {...text("team_max")} className={THIRD} type="number" min={1} max={100} />
      </Part>
      <Part title="More">
        <div className={WIDE} role="group" aria-label="Topics">
          <p className="mb-2 font-medium">Topics, 10 at most</p>
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <label key={tag.slug} className="cursor-pointer rounded-full bg-pale px-4 py-[9px] font-medium transition-colors duration-150 hover:bg-window has-checked:bg-ink has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
                <input
                  type="checkbox"
                  name="tags"
                  value={tag.slug}
                  defaultChecked={event?.tags.some((t) => t.slug === tag.slug)}
                  className="sr-only"
                />
                {tag.name}
              </label>
            ))}
          </div>
        </div>
        <TextArea label="Prizes" {...text("prizes")} className={WIDE} rows={1} maxLength={5000} />
        <TextArea label="Sponsors" {...text("sponsors")} className={WIDE} rows={1} maxLength={5000} />
      </Part>
      {!event && (
        <Part title="Who organizes it">
          <TextField
            label="Club, community or company"
            name="club"
            defaultValue={organizer?.name ?? ""}
            maxLength={200}
            required
            hint="Shown on the page of the event"
          />
          <TextField
            label="Website"
            name="club_website"
            defaultValue={organizer?.website ?? ""}
            type="url"
            placeholder="https://"
            maxLength={2000}
          />
        </Part>
      )}
      <div className="space-y-5 pt-8 lg:ml-[408px] lg:max-w-[720px]">
        <Message>{form.message}</Message>
        {/* An error on a field that is not on the screen must still be readable. */}
        {Object.keys(form.fields).length > 0 && (
          <p className="text-soft">{Object.values(form.fields).join(". ")}</p>
        )}
        <div className="flex flex-wrap items-center gap-5">
        <ActionButton type="submit" busy={form.busy}>
          {event ? "Save the changes" : "Submit the event"}
        </ActionButton>
        <p className="min-w-60 flex-1 text-sm text-soft">
          {event && event.status !== "pending"
            ? "Your changes appear once we have checked them."
            : "We check your first event before it appears on the site. The next ones appear at once."}
        </p>
        </div>
      </div>
    </form>
  );
}

function NewEvent({ user, ...props }: Props & { user: User }) {
  const [saved, setSaved] = useState<MyEvent | null>(null);
  const [organizer, setOrganizer] = useState<Organizer | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  if (saved) {
    const live = saved.status === "published";
    return (
      <div className="max-w-[60ch] space-y-6 pt-12" role="status">
        <p className="font-display text-part-s md:text-part">
          {live ? `${saved.title} is online` : `Thank you, we have received ${saved.title}`}
        </p>
        <p className="text-lg text-soft">
          {live
            ? "It appears in the lists and on the map within five minutes."
            : "It is not on the site yet. We check the first event of every organizer by hand, then it appears in the lists and on the map, and you get a notification."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button href={live ? `/event/${saved.slug}` : "/my-events"}>
            {live ? "See its page" : "See my events"}
          </Button>
          <ActionButton
            look="secondary"
            onClick={() => {
              setSaved(null);
              setOrganizer(undefined);
              setAttempt(attempt + 1);
            }}
          >
            Submit another one
          </ActionButton>
        </div>
      </div>
    );
  }
  if (organizer === undefined) return <FindOrganizer key={attempt} onFound={setOrganizer} />;
  return (
    <EventForm
      {...props}
      organizer={organizer}
      country={organizer?.country_code ?? user.country_code ?? ""}
      onSaved={(event) => {
        setSaved(event);
        window.scrollTo({ top: 0 });
      }}
    />
  );
}

/** Most people do not have an organizer profile yet: the form creates it. */
function FindOrganizer({ onFound }: { onFound: (organizer: Organizer | null) => void }) {
  return (
    <Load<{ organizer: Organizer | null }>
      load={() =>
        api<Organizer>("/me/organizer")
          .then((organizer) => ({ organizer }))
          .catch((error) => {
            if (error instanceof ApiError && error.status === 404) return { organizer: null };
            throw error;
          })
      }
      onLoaded={({ organizer }) => onFound(organizer)}
    />
  );
}

export function SubmitEvent(props: Props) {
  return <Private>{(user) => <NewEvent {...props} user={user} />}</Private>;
}

export function EditEvent({ id, ...props }: Props & { id: string }) {
  const [saved, setSaved] = useState(false);
  return (
    <Private>
      {() => (
        <Load<MyEvent[]> path="/me/events?limit=100">
          {(events) => {
            const event = events.find((e) => e.id === id);
            if (saved || !event) {
              return (
                <div className="space-y-6">
                  <Message>{saved ? "Your changes are saved." : "This event is not yours."}</Message>
                  <Button href="/my-events">See my events</Button>
                </div>
              );
            }
            if (["cancelled", "rejected"].includes(event.status)) {
              return <Message>This event can no longer be edited.</Message>;
            }
            return (
              <>
                <p className="mb-8 max-w-[60ch] text-lg text-soft">
                  {event.title}.{" "}
                  {event.status !== "pending" && (
                    <Link href={`/event/${event.slug}`} className="underline underline-offset-4">
                      See its page
                    </Link>
                  )}
                </p>
                <EventForm
                  {...props}
                  event={event}
                  organizer={null}
                  onSaved={() => {
                    setSaved(true);
                    window.scrollTo({ top: 0 });
                  }}
                />
              </>
            );
          }}
        </Load>
      )}
    </Private>
  );
}
