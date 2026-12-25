"use client";

import { ImageDownIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cleanName, saveBlob } from "@/lib/files/request";
import { toDrawing, type Drawing, type Picture } from "@/lib/picture";
import { toPng, withText, type TextLine } from "./picture-text";

type Made = Drawing | (Picture & { lines?: TextLine[] });

/** Saves a drawing as a PNG, which works everywhere, or as an SVG, which stays sharp. */
export function SavePicture({ name, make }: { name: string; make: () => Promise<Made> }) {
  const [status, setStatus] = useState<string>();

  async function save(kind: "png" | "svg") {
    setStatus(undefined);
    try {
      const made = await make();
      const drawing =
        "svg" in made ? made : toDrawing(withText(made, made.title, made.lines ?? []));
      const blob =
        kind === "png" ? await toPng(drawing) : new Blob([drawing.svg], { type: "image/svg+xml" });
      saveBlob(blob, `Sage - ${cleanName(name)}.${kind}`);
      setStatus("Saved. Look in your downloads.");
    } catch (error) {
      console.error("Could not save the picture:", error);
      setStatus("This picture could not be saved. Please try again.");
    }
  }

  return (
    <div className="-ml-3 flex flex-wrap items-center gap-x-1">
      <Button
        variant="ghost"
        size="lg"
        className="px-3 text-sm text-muted-foreground"
        onClick={() => void save("png")}
      >
        <ImageDownIcon aria-hidden />
        Save as picture
      </Button>
      <Button
        variant="ghost"
        size="lg"
        className="px-3 text-sm text-muted-foreground"
        onClick={() => void save("svg")}
      >
        <span className="sr-only">Save as </span>SVG
      </Button>
      <p role="status" className="px-3 text-sm text-muted-foreground empty:hidden">
        {status}
      </p>
    </div>
  );
}
