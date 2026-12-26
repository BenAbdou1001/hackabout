/** Shapes returned by the API (backend/app/dto), limited to what the site uses. */

export type Country = {
  code: string;
  name: string;
  region: string;
  subregion: string;
};

export type CountryWithCount = Country & { upcoming_events: number };

export type Tag = { slug: string; name: string };

export type ApiEvent = {
  id: string;
  slug: string;
  title: string;
  type: string;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  format: string | null;
  country: Country | null;
  city: string | null;
  is_free: boolean | null;
  price: string | null;
  currency: string | null;
  registration_url: string | null;
  eligibility: string | null;
  open_to_all: boolean | null;
  source_url: string | null;
};

export type EventDetails = ApiEvent & {
  description: string | null;
  registration_deadline: string | null;
  venue: string | null;
  price_includes: string | null;
  team_min: number | null;
  team_max: number | null;
  capacity: number | null;
  level: string | null;
  language: string | null;
  prizes: string | null;
  sponsors: string | null;
  organizer_id: string | null;
  organizer_name: string | null;
  organizer_url: string | null;
  image_url: string | null;
  ai_fields: string[] | null;
  tags: Tag[];
};

export type EventPage = { items: EventDetails[]; total: number };

export type MyEvent = EventDetails & { pending_changes: string[] };

export type Organizer = {
  id: string;
  name: string;
  description: string | null;
  website: string | null;
  country_code: string | null;
};

export type User = {
  id: string;
  email: string;
  full_name: string;
  country_code: string | null;
  email_verified: boolean;
};

export type Session = { user: User | null; unread: number; bookmarks: string[] };

export type Notification = {
  id: string;
  type: string;
  fields: string[];
  event: { id: string; slug: string; title: string; starts_at: string | null };
  read_at: string | null;
  created_at: string;
};

/** An event ready to be displayed: every text is final. */
export type EventView = {
  slug: string;
  type: string;
  title: string;
  countryCode: string | null;
  online: boolean;
  cancelled: boolean;
  dates: string;
  /** Without the day of the week: "14 Jan". */
  days: string;
  what: string;
  /** The city alone: "Oran". */
  where: string;
  /** "Oran, Algeria". */
  place: string;
  price: string;
  /** Price for a card, null when unknown. */
  cost: string | null;
  registerUrl: string | null;
};
