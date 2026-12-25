"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, ApiError } from "@/lib/client";
import { Message, Select, TextArea } from "./fields";
import { useSession } from "./Session";
import { ActionButton } from "./ui";

const REASONS = [
  { value: "wrong_info", label: "Something is wrong" },
  { value: "cancelled", label: "The event is cancelled" },
  { value: "duplicate", label: "This event is listed twice" },
  { value: "spam", label: "This is not a real event" },
  { value: "other", label: "Something else" },
];

export function ReportButton({ id, slug }: { id: string; slug: string }) {
  const { user } = useSession();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState("");

  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setState("busy");
    setError("");
    try {
      const message = String(data.get("message")).trim() || null;
      await api(`/events/${id}/report`, "POST", { reason: data.get("reason"), message });
      setState("sent");
    } catch (problem) {
      setState("idle");
      setError(problem instanceof ApiError ? problem.message : "Your report was not sent.");
    }
  };

  return (
    <>
      <button
        type="button"
        className="min-h-11 font-medium underline underline-offset-4"
        onClick={() => {
          if (!user) return router.push(`/login?next=${encodeURIComponent(`/event/${slug}`)}`);
          setState("idle");
          dialog.current?.showModal();
        }}
      >
        Report a mistake
      </button>
      <dialog
        ref={dialog}
        aria-label="Report a mistake"
        className="m-auto w-[480px] max-w-[calc(100vw-2rem)] rounded-xl bg-white shadow-panel backdrop:bg-ink/40"
      >
        <div className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[26px] font-bold tracking-[-0.01em]">
              Report a mistake
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
              className="-mr-2 grid size-11 place-items-center rounded-lg hover:bg-hover"
            >
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>
          {state === "sent" ? (
            <Message>Thank you. We will check this event.</Message>
          ) : (
            <form onSubmit={send} className="space-y-5">
              <Select label="What is wrong?" name="reason" options={REASONS} required />
              <TextArea label="Details" name="message" rows={4} maxLength={1000} />
              <Message>{error}</Message>
              <ActionButton type="submit" busy={state === "busy"}>
                Send the report
              </ActionButton>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
