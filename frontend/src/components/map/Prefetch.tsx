"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Loads a whole page ahead of the click, once the pointer has stayed long enough to mean it. */
export function Prefetch({ href }: { href: string }) {
  const [meant, setMeant] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMeant(true), 80);
    return () => clearTimeout(timer);
  }, []);
  return meant ? <Link href={href} prefetch aria-hidden tabIndex={-1} className="absolute size-px" /> : null;
}
