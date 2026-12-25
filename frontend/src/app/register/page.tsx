import type { Metadata } from "next";
import { AuthShell } from "@/components/account/AuthShell";
import { LoginForm } from "@/components/account/LoginForm";
import { hasGoogle } from "@/lib/api";

export const metadata: Metadata = { title: "Create an account", robots: { index: false } };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <AuthShell title="Create an account" code="JP">
      <p className="mb-8 max-w-[44ch] text-lg text-soft">
        Bookmark events, hear about it when they change, and submit your own.
      </p>
      <LoginForm create next={next} google={await hasGoogle()} />
    </AuthShell>
  );
}
