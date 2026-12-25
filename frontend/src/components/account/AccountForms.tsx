"use client";

import { useRef } from "react";
import { api } from "@/lib/client";
import type { User } from "@/lib/types";
import { Message, Select, TextField } from "../fields";
import { useSession } from "../Session";
import { ActionButton } from "../ui";
import { Private } from "./Private";
import { useForm } from "./useForm";
import type { Option } from "@/lib/filters";

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-18 gap-y-6 border-t border-ink py-10 md:grid-cols-[280px_minmax(0,440px)]">
      <h2 className="font-display text-[26px] leading-[1.2] font-bold tracking-[-0.01em]">{title}</h2>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

function Profile({ user, countries }: { user: User; countries: Option[] }) {
  const { change } = useSession();
  const form = useForm();
  return (
    <Part title="Profile">
      <form
        className="space-y-5"
        onSubmit={form.onSubmit(async ({ full_name, country_code }) => {
          const saved = await api<User>("/auth/me", "PATCH", {
            full_name,
            country_code: country_code || null,
          });
          change({ user: saved });
          return "Your profile is saved.";
        })}
      >
        <Message>{form.message}</Message>
        <TextField
          label="Name"
          name="full_name"
          defaultValue={user.full_name}
          autoComplete="name"
          maxLength={120}
          required
          error={form.fields.full_name}
        />
        <Select
          label="Country"
          name="country_code"
          defaultValue={user.country_code ?? ""}
          options={countries}
          empty="Not specified"
        />
        <ActionButton type="submit" busy={form.busy}>
          Save
        </ActionButton>
      </form>
    </Part>
  );
}

function Email({ user }: { user: User }) {
  const form = useForm();
  return (
    <Part title="Email">
      <p className="break-words">
        <strong>{user.email}</strong>
        <br />
        {user.email_verified ? "This address is confirmed." : "This address is not confirmed yet."}
      </p>
      <Message>{form.message}</Message>
      {!user.email_verified && (
        <ActionButton
          look="secondary"
          busy={form.busy}
          onClick={() =>
            form.run(async () => {
              await api("/auth/verify-email/send", "POST");
              return "A new link is on its way. It works for 2 days.";
            })
          }
        >
          Send the link again
        </ActionButton>
      )}
    </Part>
  );
}

function Password() {
  const form = useForm();
  return (
    <Part title="Password">
      <form
        className="space-y-5"
        onSubmit={form.onSubmit(async ({ current_password, new_password }, element) => {
          await api("/auth/password", "POST", {
            current_password: current_password || null,
            new_password,
          });
          element.reset();
          return "Your password is changed. Your other devices are logged out.";
        })}
      >
        <Message>{form.message}</Message>
        <TextField
          label="Current password"
          name="current_password"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          hint="Leave it empty if you always log in with Google"
          error={form.fields.current_password}
        />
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
    </Part>
  );
}

function Deletion() {
  const { reload } = useSession();
  const form = useForm();
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <Part title="Delete my account">
      <p className="text-soft">
        Your bookmarks, notifications and organizer profile are deleted for good.
      </p>
      <ActionButton look="secondary" onClick={() => dialog.current?.showModal()}>
        Delete my account
      </ActionButton>
      <dialog
        ref={dialog}
        aria-label="Delete my account"
        className="m-auto w-[440px] max-w-[calc(100vw-2rem)] rounded-xl bg-white shadow-panel backdrop:bg-ink/40"
      >
        <form
          className="space-y-5 p-6"
          onSubmit={form.onSubmit(async ({ password }) => {
            await api("/auth/me/delete", "POST", { password: password || null });
            await reload(); // then the page goes back to the home page by itself
          })}
        >
          <h2 className="font-display text-[26px] font-bold tracking-[-0.01em]">
            Delete my account?
          </h2>
          <p>This cannot be undone.</p>
          <Message>{form.message}</Message>
          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            hint="Leave it empty if you always log in with Google"
          />
          <div className="flex flex-wrap gap-2">
            <ActionButton type="submit" busy={form.busy}>
              Delete for good
            </ActionButton>
            <ActionButton look="secondary" onClick={() => dialog.current?.close()}>
              Keep my account
            </ActionButton>
          </div>
        </form>
      </dialog>
    </Part>
  );
}

export function AccountForms({ countries }: { countries: Option[] }) {
  return (
    <Private>
      {(user) => (
        <>
          <Profile user={user} countries={countries} />
          <Email user={user} />
          <Password />
          <Deletion />
        </>
      )}
    </Private>
  );
}
