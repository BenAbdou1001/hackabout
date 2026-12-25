import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { MyEvents } from "@/components/account/MyEvents";

export const metadata: Metadata = { title: "My events", robots: { index: false } };

export default function Page() {
  return (
    <AccountShell title="My events" current="/my-events">
      <MyEvents />
    </AccountShell>
  );
}
