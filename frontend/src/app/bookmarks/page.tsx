import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { Bookmarks } from "@/components/account/Bookmarks";

export const metadata: Metadata = { title: "Bookmarks", robots: { index: false } };

export default function Page() {
  return (
    <AccountShell title="Bookmarks" current="/bookmarks">
      <Bookmarks />
    </AccountShell>
  );
}
