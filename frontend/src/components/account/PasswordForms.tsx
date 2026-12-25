"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { Message, TextField } from "../fields";
import { useSession } from "../Session";
import { ActionButton, Button } from "../ui";
import { useForm } from "./useForm";

export function ForgotPasswordForm() {
  const form = useForm();
  return (
    <form
      className="space-y-5"
      onSubmit={form.onSubmit(async ({ email }) => {
        await api("/auth/password/forgot", "POST", { email });
        return "If an account exists with this address, a link is on its way. It works for 1 hour.";
      })}
    >
      <Message>{form.message}</Message>
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        error={form.fields.email}
      />
      <ActionButton type="submit" busy={form.busy}>
        Send me a link
      </ActionButton>
    </form>
  );
}

/** The token is after the # of the link: it is never sent in the address of a request. */
function useToken(): string | null {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows it
    setToken(value);
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  return token;
}

export function ResetPasswordForm() {
  const token = useToken();
  const form = useForm();
  const [done, setDone] = useState(false);
  if (token === null) return null;
  if (done || !token) {
    return (
      <div className="space-y-6">
        <Message>
          {done ? "Your password is changed. You can log in." : "This link is not complete."}
        </Message>
        <Button href={done ? "/login" : "/forgot-password"}>
          {done ? "Log in" : "Ask for a new link"}
        </Button>
      </div>
    );
  }
  return (
    <form
      className="space-y-5"
      onSubmit={form.onSubmit(async ({ new_password }) => {
        await api("/auth/password/reset", "POST", { token, new_password });
        setDone(true);
      })}
    >
      <Message>{form.message}</Message>
      <TextField
        label="New password"
        name="new_password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
        required
        hint="8 characters at least"
        error={form.fields.new_password}
      />
      <ActionButton type="submit" busy={form.busy}>
        Change my password
      </ActionButton>
    </form>
  );
}

export function VerifyEmail() {
  const token = useToken();
  const { user, ready, change } = useSession();
  const form = useForm();
  if (token === null || !ready) return <p>One moment...</p>;
  if (user?.email_verified) return <Message>Your email address is confirmed.</Message>;
  if (!token) return <Message>This link is not complete. Open it again from the email.</Message>;
  if (!user) {
    return (
      <div className="space-y-6">
        <Message>Log in first, then open the link of the email again.</Message>
        <Button href="/login">Log in</Button>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <Message>{form.message}</Message>
      <p className="text-lg">
        Confirm that <strong>{user.email}</strong> is your address.
      </p>
      <ActionButton
        busy={form.busy}
        onClick={() =>
          form.run(async () => {
            await api("/auth/verify-email", "POST", { token });
            change({ user: { ...user, email_verified: true } });
          })
        }
      >
        Confirm my address
      </ActionButton>
      {form.message && (
        <p>
          You can ask for a new link in{" "}
          <Link href="/account" className="underline underline-offset-4">
            your account
          </Link>
          .
        </p>
      )}
    </div>
  );
}
