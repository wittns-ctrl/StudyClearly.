"use client";

import { DownloadIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { FileSource } from "@/lib/files/request";

// Loaded only when it is opened, to keep pages light.
const DownloadDialog = dynamic(() =>
  import("./download-dialog").then((module) => module.DownloadDialog),
);

export function DownloadButton({
  source,
  label = "Download",
  about,
  variant = "outline",
  className,
  disabled,
  before,
}: {
  source: FileSource;
  label?: string;
  /** For screen readers, where several buttons say the same: what this one downloads. */
  about?: string;
  variant?: "outline" | "ghost";
  className?: string;
  disabled?: boolean;
  /** Saves the last words, for what is still being written. */
  before?: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [wasOpened, setWasOpened] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size="lg"
        className={className}
        disabled={disabled}
        onClick={async () => {
          await before?.();
          setWasOpened(true);
          setOpen(true);
        }}
      >
        <DownloadIcon aria-hidden />
        {label}
        {about && <span className="sr-only"> {about}</span>}
      </Button>
      {wasOpened && <DownloadDialog source={source} open={open} onOpenChange={setOpen} />}
    </>
  );
}
