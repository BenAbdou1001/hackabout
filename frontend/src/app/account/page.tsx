import type { Metadata } from "next";
import { connection } from "next/server";
import { AccountForms } from "@/components/account/AccountForms";
import { AccountShell } from "@/components/account/AccountShell";
import { getCountryOptions } from "@/lib/api";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

export default async function AccountPage() {
  // Rendered on request: the API is not reachable while the site is being built.
  await connection();
  return (
    <AccountShell title="Account" current="/account">
      <AccountForms countries={await getCountryOptions()} />
    </AccountShell>
  );
}
