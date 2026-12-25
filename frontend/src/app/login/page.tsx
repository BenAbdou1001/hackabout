import type { Metadata } from "next";
import { AuthShell } from "@/components/account/AuthShell";
import { LoginForm } from "@/components/account/LoginForm";
import { hasGoogle } from "@/lib/api";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  return (
    <AuthShell title="Log in" code="DZ">
      <LoginForm
        next={next}
        google={await hasGoogle()}
        notice={error === "google" ? "The sign-in with Google did not work. Try again." : ""}
      />
    </AuthShell>
  );
}
