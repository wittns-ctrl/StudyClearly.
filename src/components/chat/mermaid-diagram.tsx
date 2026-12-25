"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cleanDiagram, MAX_DIAGRAM_LENGTH } from "@/lib/diagram-text";
import { parseTimeline } from "@/lib/timeline";
import { TimelineList } from "./timeline-list";

type Drawn = { src: string; width: number; height: number };

let loading: Promise<(typeof import("mermaid"))["default"]> | null = null;

/** Loads Mermaid only when an answer has a diagram. */
function loadMermaid() {
  loading ??= import("mermaid").then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "stricter",
      theme: "neutral",
      maxTextSize: MAX_DIAGRAM_LENGTH,
    });
    return mermaid;
  });
  return loading;
}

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
  const [result, setResult] = useState<Drawn | "failed" | null>(null);
  const drawn = text ? result : "failed";

  useEffect(() => {
    if (!text) return;
    let current = true;
    const width = box.current?.clientWidth ?? 360;
    loadMermaid()
      .then((mermaid) =>
        mermaid.render(`diagram-${crypto.randomUUID()}`, text, { availableWidth: width }),
      )
      .then((result) => {
        if (current) setResult(toImage(result.svg, result.width, result.height));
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
            src={drawn.src}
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
      <details className="text-sm" open={drawn === "failed"}>
        <summary className="cursor-pointer text-muted-foreground">Diagram as text</summary>
        <pre className="mt-1 overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs">{code}</pre>
      </details>
    </figure>
  );
}

function toImage(svg: string, width: number, height: number): Drawn {
  const document = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = document.documentElement;
  if (root.nodeName !== "svg" || document.querySelector("parsererror")) throw new Error("not svg");
  // An image needs its own size.
  root.setAttribute("width", String(Math.ceil(width)));
  root.setAttribute("height", String(Math.ceil(height)));
  // The style holds Mermaid's colours and fonts, so only its sizing is overridden.
  root.setAttribute(
    "style",
    `${root.getAttribute("style") ?? ""};max-width:none;width:${Math.ceil(width)}px`,
  );
  const text = new XMLSerializer().serializeToString(root);
  return {
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`,
    width: Math.ceil(width),
    height: Math.ceil(height),
  };
}
