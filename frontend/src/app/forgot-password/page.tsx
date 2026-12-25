import type { Metadata } from "next";
import { AuthShell } from "@/components/account/AuthShell";
import { ForgotPasswordForm } from "@/components/account/PasswordForms";

export const metadata: Metadata = { title: "Forgotten password", robots: { index: false } };

export default function Page() {
  return (
    <AuthShell title="Forgotten password" code="BR">
      <ForgotPasswordForm />
    </AuthShell>
  );
}
