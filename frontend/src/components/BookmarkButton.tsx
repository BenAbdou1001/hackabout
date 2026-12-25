"use client";

import { Bookmark } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/client";
import { useSession } from "./Session";
import { ActionButton } from "./ui";

export function BookmarkButton({ id, slug }: { id: string; slug: string }) {
  const { user, bookmarks, change } = useSession();
  const router = useRouter();
  const [error, setError] = useState("");
  const saved = bookmarks.includes(id);

  const toggle = async () => {
    if (!user) return router.push(`/login?next=${encodeURIComponent(`/event/${slug}`)}`);
    setError("");
    const next = saved ? bookmarks.filter((b) => b !== id) : [...bookmarks, id];
    change({ bookmarks: next });
    try {
      await api(`/me/bookmarks/${id}`, saved ? "DELETE" : "PUT");
    } catch (e) {
      change({ bookmarks });
      setError(e instanceof ApiError ? e.message : "This bookmark was not saved.");
    }
  };

  return (
    <>
      <ActionButton look="secondary" aria-pressed={saved} onClick={toggle}>
        <Bookmark
          size={20}
          strokeWidth={1.75}
          fill={saved ? "currentColor" : "none"}
          aria-hidden
          className={`transition-transform duration-300 ease-out ${saved ? "scale-110" : ""}`}
        />
        {saved ? "Bookmarked" : "Bookmark"}
      </ActionButton>
      {error && (
        <p role="alert" className="basis-full font-medium">
          {error}
        </p>
      )}
    </>
  );
}
