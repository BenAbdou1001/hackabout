import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { EditEvent } from "@/components/account/EventForm";
import { getCountryOptions, getTags } from "@/lib/api";

export const metadata: Metadata = { title: "Edit an event", robots: { index: false } };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, countries, tags] = await Promise.all([params, getCountryOptions(), getTags()]);
  return (
    <AccountShell title="Edit an event" current="/my-events">
      <EditEvent id={id} countries={countries} tags={tags} />
    </AccountShell>
  );
}
