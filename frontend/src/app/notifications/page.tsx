import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { Notifications } from "@/components/account/Notifications";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

export default function Page() {
  return (
    <AccountShell title="Notifications" current="/notifications">
      <Notifications />
    </AccountShell>
  );
}
