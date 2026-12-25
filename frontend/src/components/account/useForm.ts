"use client";

import { useState } from "react";
import { ApiError } from "@/lib/client";

/** State shared by every form: one action at a time, messages by field. */
export function useForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  const run = async (action: () => Promise<string | void>) => {
    setBusy(true);
    setMessage("");
    setFields({});
    try {
      setMessage((await action()) ?? "");
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      setMessage(error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      if (error instanceof ApiError) setFields(error.fields);
    } finally {
      setBusy(false);
    }
  };

  /** Handler of a form: gives its fields as trimmed texts, passwords untouched. */
  const onSubmit =
    (action: (values: Record<string, string>, form: HTMLFormElement) => Promise<string | void>) =>
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      const values: Record<string, string> = {};
      for (const [key, value] of new FormData(form)) {
        if (typeof value === "string") values[key] = key.includes("password") ? value : value.trim();
      }
      void run(() => action(values, form));
    };

  return { busy, message, fields, run, onSubmit };
}
