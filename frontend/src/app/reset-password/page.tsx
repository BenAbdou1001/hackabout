import type { Metadata } from "next";
import { AuthShell } from "@/components/account/AuthShell";
import { ResetPasswordForm } from "@/components/account/PasswordForms";

export const metadata: Metadata = { title: "New password", robots: { index: false } };

export default function Page() {
  return (
    <AuthShell title="New password" code="BR">
      <ResetPasswordForm />
    </AuthShell>
  );
}
