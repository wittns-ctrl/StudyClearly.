"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cleanDiagram } from "@/lib/diagram-text";
import { svgUrl, type Drawing } from "@/lib/picture";
import { parseTimeline } from "@/lib/timeline";
import { drawMermaid } from "./draw-mermaid";
import { SavePicture } from "./save-picture";
import { TimelineList } from "./timeline-list";

/**
 * Draws a Mermaid diagram the AI wrote. The SVG is shown as an image, which cannot run scripts or
 * load anything, as well as Mermaid's own strict settings.
 */
export function MermaidDiagram({ code }: { code: string }) {
  const timeline = useMemo(() => parseTimeline(cleanDiagram(code) ?? ""), [code]);
  if (timeline) return <TimelineList timeline={timeline} />;
  return <MermaidImage code={code} />;
}

function MermaidImage({ code }: { code: string }) {
  const box = useRef<HTMLDivElement>(null);
  const text = useMemo(() => cleanDiagram(code), [code]);
  const [result, setResult] = useState<Drawing | "failed" | null>(null);
  const drawn = text ? result : "failed";

  useEffect(() => {
    if (!text) return;
    let current = true;
    const width = box.current?.clientWidth ?? 360;
    drawMermaid(text, width)
      .then((drawing) => {
        if (current) setResult(drawing);
      })
      .catch(() => {
        if (current) setResult("failed");
      });
    return () => {
      current = false;
    };
  }, [text]);

  return (
    <figure ref={box} className="flex flex-col gap-2">
      {drawn === null && (
        <p className="animate-pulse rounded-lg border p-3 text-sm text-muted-foreground">
          Drawing the diagram…
        </p>
      )}
      {drawn === "failed" && (
        <p className="rounded-lg border p-3 text-sm text-muted-foreground">
          This diagram could not be drawn. Its description is below.
        </p>
      )}
      {drawn && drawn !== "failed" && (
        <div className="overflow-x-auto rounded-lg border bg-white p-2" tabIndex={0}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL, drawn in the browser */}
          <img
            src={svgUrl(drawn.svg)}
            alt="Diagram. Its text description is below."
            width={drawn.width}
            height={drawn.height}
            className="mx-auto h-auto max-w-none"
            // Fit the screen, but not so small that labels become unreadable.
            style={{
              width: `max(100%, ${Math.round(drawn.width * 0.7)}px)`,
              maxWidth: drawn.width,
            }}
          />
        </div>
      )}
      {drawn && drawn !== "failed" && (
        <SavePicture name="Diagram" make={() => Promise.resolve(drawn)} />
      )}
      <details className="text-sm" open={drawn === "failed"}>
        <summary className="cursor-pointer py-3 text-muted-foreground">Diagram as text</summary>
        <pre className="mt-1 overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs">{code}</pre>
      </details>
    </figure>
  );
}
