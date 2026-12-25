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
