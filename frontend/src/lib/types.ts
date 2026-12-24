/** Shapes returned by the API (backend/app/dto/event.py), limited to what the site uses. */

export type Country = {
  code: string;
  name: string;
  region: string;
  subregion: string;
};

export type CountryWithCount = Country & { upcoming_events: number };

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

export type EventPage = { items: ApiEvent[]; total: number };

/** An event ready to be displayed: every text is final. */
export type EventView = {
  slug: string;
  title: string;
  countryCode: string | null;
  online: boolean;
  cancelled: boolean;
  dates: string;
  what: string;
  where: string;
  audience: string;
  price: string;
  registerUrl: string | null;
};
