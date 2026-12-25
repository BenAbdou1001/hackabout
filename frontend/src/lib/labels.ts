/** Names of the event fields, for notifications and pending changes. */
const FIELDS: Record<string, string> = {
  title: "name",
  description: "description",
  type: "event type",
  status: "status",
  starts_at: "start date",
  ends_at: "end date",
  registration_deadline: "end of registration",
  format: "format",
  country_code: "country",
  city: "city",
  venue: "place",
  is_free: "price",
  price: "price",
  currency: "price",
  price_includes: "what the price includes",
  registration_url: "registration link",
  team_min: "team size",
  team_max: "team size",
  capacity: "number of places",
  eligibility: "who can attend",
  open_to_all: "who can attend",
  level: "level",
  language: "language",
  prizes: "prizes",
  sponsors: "sponsors",
  image_url: "image",
  tags: "tags",
};

export function fieldNames(fields: string[]): string {
  return [...new Set(fields.map((f) => FIELDS[f] ?? f.replaceAll("_", " ")))].join(", ");
}
