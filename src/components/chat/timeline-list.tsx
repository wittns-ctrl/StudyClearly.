"use client";

import type { Timeline } from "@/lib/timeline";
import type { TextLine } from "./picture-text";
import { SavePicture } from "./save-picture";

/** Draws a timeline as a vertical list, which fits any screen. */
export function TimelineList({ timeline }: { timeline: Timeline }) {
  const lines = timeline.sections.flatMap(({ name, periods }): TextLine[] => [
    ...(name ? [{ text: name }] : []),
    ...periods.flatMap(({ period, events }) => [
      { text: period, bold: true, dot: true },
      ...events.map((event) => ({ text: event, dot: false })),
    ]),
  ]);
  return (
    <figure className="flex flex-col gap-3 rounded-lg border p-4">
      {timeline.title && <figcaption className="font-semibold">{timeline.title}</figcaption>}
      {timeline.sections.map((section, index) => (
        <div key={index} className="flex flex-col gap-2">
          {section.name && (
            <h3 className="text-sm font-medium text-muted-foreground">{section.name}</h3>
          )}
          <ol className="flex flex-col">
            {section.periods.map(({ period, events }, row) => (
              <li key={row} className="group relative flex gap-3 pb-4 pl-5 last:pb-0">
                {/* The line and dot. */}
                <span
                  aria-hidden
                  className="absolute top-1.5 left-0 size-2.5 rounded-full bg-blue-600 dark:bg-blue-400"
                />
                <span
                  aria-hidden
                  className="absolute top-4 bottom-0 left-[4.5px] w-px bg-muted-foreground/40 group-last:hidden"
                />
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold">{period}</span>
                  {events.length > 0 && (
                    <ul className="flex flex-col gap-0.5 text-sm">
                      {events.map((event, item) => (
                        <li key={item}>{event}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      ))}
      <SavePicture
        name={timeline.title ?? "Timeline"}
        make={() =>
          Promise.resolve({ width: 400, height: 0, title: timeline.title, inside: "", lines })
        }
      />
    </figure>
  );
}
