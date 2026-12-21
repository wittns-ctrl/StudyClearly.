"use client";

import { useLinkStatus } from "next/link";

/** A link's text, replaced while the page it opens is loading. */
export function PendingLabel({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return pending ? <span className="animate-pulse">Loading…</span> : children;
}
