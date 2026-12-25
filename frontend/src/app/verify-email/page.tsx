import type { Metadata } from "next";
import { AuthShell } from "@/components/account/AuthShell";
import { VerifyEmail } from "@/components/account/PasswordForms";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

export default function Page() {
  return (
    <AuthShell title="Confirm your email" code="IN">
      <VerifyEmail />
    </AuthShell>
  );
}
