"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api, safeNext } from "@/lib/client";
import { Message, TextField } from "../fields";
import { useSession } from "../Session";
import { ActionButton } from "../ui";
import { useForm } from "./useForm";

/** Login or creation of an account. */
export function LoginForm({
  create = false,
  next,
  google,
  notice = "",
}: {
  create?: boolean;
  next?: string;
  google: boolean;
  notice?: string;
}) {
  const router = useRouter();
  const { user, reload } = useSession();
  const form = useForm();
  const target = safeNext(next);
  const other = `${create ? "/login" : "/register"}${target === "/" ? "" : `?next=${encodeURIComponent(target)}`}`;

  // Already logged in, or just now.
  useEffect(() => {
    if (user) router.replace(target);
  }, [user, router, target]);

  const submit = form.onSubmit(async (values) => {
    await api(create ? "/auth/register" : "/auth/login", "POST", values);
    await reload();
  });

  return (
    <div className="space-y-5">
      <Message>{form.message || notice}</Message>
      {google && (
        <>
          <a
            href={`/api/auth/google?next=${encodeURIComponent(target)}`}
            className="flex h-[46px] items-center justify-center rounded-full border border-line bg-white font-medium transition duration-150 hover:bg-hover active:scale-[0.98]"
          >
            Continue with Google
          </a>
          <p className="text-soft">Or with your email:</p>
        </>
      )}
      <form onSubmit={submit} className="space-y-5">
        {create && (
          <TextField
            label="Name"
            name="full_name"
            autoComplete="name"
            maxLength={120}
            required
            error={form.fields.full_name}
          />
        )}
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          error={form.fields.email}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete={create ? "new-password" : "current-password"}
          minLength={create ? 8 : undefined}
          maxLength={128}
          required
          hint={create ? "8 characters at least" : undefined}
          error={form.fields.password}
        />
        <ActionButton type="submit" busy={form.busy} className="w-full">
          {create ? "Create my account" : "Log in"}
        </ActionButton>
      </form>
      <div className="flex flex-wrap justify-between gap-x-6 font-medium">
        <Link href={other} className="flex items-center py-1 text-blue underline-offset-4 hover:underline">
          {create ? "I already have an account" : "Create an account"}
        </Link>
        {!create && (
          <Link
            href="/forgot-password"
            className="flex items-center py-1 text-blue underline-offset-4 hover:underline"
          >
            Forgotten password
          </Link>
        )}
      </div>
    </div>
  );
}
