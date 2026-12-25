"use client";

import { CheckIcon, CopyIcon, ExternalLinkIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { findLinks } from "@/lib/trusted-links";

// Shared by answers and notes.

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2_000);
  }

  return (
    <Button
      variant="ghost"
      size="lg"
      className="px-3 text-sm text-muted-foreground"
      onClick={() => void copy()}
    >
      {state === "copied" ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
      <span aria-live="polite">
        {state === "copied" ? "Copied" : state === "failed" ? "Could not copy" : label}
      </span>
    </Button>
  );
}

export function TrustedLinks({ urls }: { urls: string[] }) {
  const links = findLinks(urls);
  if (links.length === 0) return null;
  return (
    <div className="text-sm">
      <p className="text-muted-foreground">Learn more</p>
      <ul className="flex flex-wrap gap-x-4">
        {links.map(({ url, title }) => (
          <li key={url}>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 underline underline-offset-4"
            >
              {title}
              <ExternalLinkIcon aria-hidden className="size-3.5" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
