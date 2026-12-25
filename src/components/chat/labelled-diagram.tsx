"use client";

import { useMemo } from "react";
import { isRtl } from "@/lib/files/direction";
import { partsPicture, type PartsSpec } from "@/lib/labelled-diagram";
import { svgUrl, toDrawing } from "@/lib/picture";
import { SavePicture } from "./save-picture";

/** A drawing with numbers on its parts, and their names below it, where they always fit. */
export function LabelledDiagram({ spec }: { spec: PartsSpec }) {
  const drawing = useMemo(() => toDrawing(partsPicture(spec)), [spec]);
  return (
    <figure className="flex flex-col gap-3 rounded-lg border p-3">
      {spec.title && (
        <figcaption dir="auto" className="text-sm font-medium">
          {spec.title}
        </figcaption>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn in the browser */}
      <img
        src={svgUrl(drawing.svg)}
        alt="Drawing with a number on each part. The names are in the list below."
        width={drawing.width}
        height={drawing.height}
        className="h-auto w-full max-w-lg self-center rounded-lg bg-white"
      />
      <ol
        dir={isRtl(spec.labels[0]) ? "rtl" : "ltr"}
        className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3"
      >
        {spec.labels.map((label, index) => (
          <li key={label} className="flex items-start gap-2">
            <span className="grid size-5 shrink-0 place-items-center rounded-full border border-foreground/60 text-xs font-semibold">
              {index + 1}
            </span>
            <span className="min-w-0 wrap-anywhere">{label}</span>
          </li>
        ))}
      </ol>
      <SavePicture
        name={spec.title ?? "Diagram"}
        make={() =>
          Promise.resolve({
            ...partsPicture(spec),
            lines: spec.labels.map((label, index) => ({ mark: `${index + 1}.`, text: label })),
          })
        }
      />
    </figure>
  );
}
