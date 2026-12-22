"use client";

/** A timeline the AI wrote in Mermaid's timeline syntax. */
export type Timeline = {
  title?: string;
  sections: { name?: string; periods: { period: string; events: string[] }[] }[];
};

const MAX_PERIODS = 40;

/** Reads Mermaid timeline text, or returns null if it is not a simple timeline. */
export function parseTimeline(text: string): Timeline | null {
  const lines = text.split("\n").map((line) => line.trim());
  if (!/^timeline\b/.test(lines[0] ?? "")) return null;
  const timeline: Timeline = { sections: [{ periods: [] }] };
  let count = 0;
  for (const line of lines.slice(1)) {
    if (!line || line.startsWith("%%") || /^acc(Title|Descr)\b/.test(line)) continue;
    const title = /^title\s+(.+)$/.exec(line);
    if (title) {
      timeline.title = title[1];
      continue;
    }
    const section = /^section\s+(.+)$/.exec(line);
    if (section) {
      timeline.sections.push({ name: section[1], periods: [] });
      continue;
    }
    const parts = line.split(/\s*:\s*/);
    const periods = timeline.sections.at(-1)!.periods;
    if (line.startsWith(":")) {
      // More events for the period above.
      const last = periods.at(-1);
      if (!last) return null;
      last.events.push(...parts.slice(1).filter(Boolean));
      continue;
    }
    if (++count > MAX_PERIODS) return null;
    periods.push({ period: parts[0], events: parts.slice(1).filter(Boolean) });
  }
  timeline.sections = timeline.sections.filter((section) => section.periods.length > 0);
  return count > 0 ? timeline : null;
}

/** Draws a timeline as a vertical list, which fits any screen. */
export function TimelineList({ timeline }: { timeline: Timeline }) {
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
    </figure>
  );
}
