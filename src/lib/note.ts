import { findCategory, type CategoryId } from "@/lib/categories";

// The rules for notes, shared by the browser and the server.

export const MAX_NOTES = 500;
export const MAX_FOLDERS = 100;
export const MAX_NOTE_TITLE = 120;
/** Also the longest answer that can be saved. */
export const MAX_NOTE_LENGTH = 20_000;
export const MAX_FOLDER_NAME = 60;
/** Too little to make a quiz or flashcards from. */
const MIN_STUDY_LENGTH = 60;

export type NoteText = {
  title: string;
  content: string;
  category: CategoryId;
  folderId: number | null;
};

const oneLine = (text: string) => text.replace(/\0/g, "").replace(/\s+/g, " ").trim();

/** Shortens a text without cutting a letter in half. */
function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const kept = text.slice(0, max - 1).replace(/[\ud800-\udbff]$/, "");
  return `${kept.trimEnd()}…`;
}

/** A title made from a question, an answer or the first line of a note. */
export function titleFrom(text: string): string {
  const line = text.split("\n").find((each) => plainSnippet(each));
  return cut(plainSnippet(line ?? "") || "Untitled note", MAX_NOTE_TITLE);
}

/** Checks a note from a browser. A note without a title gets one from its first line. */
export function readNote(value: Record<string, unknown>): NoteText | null {
  const { title, content, folderId } = value;
  const category = findCategory(value.category)?.id;
  if (typeof title !== "string" || typeof content !== "string" || !category) return null;
  if (title.length > MAX_NOTE_TITLE || content.length > MAX_NOTE_LENGTH) return null;
  if (folderId !== null && !Number.isSafeInteger(folderId)) return null;
  const text = content.replace(/\0/g, "");
  return {
    title: oneLine(title) || titleFrom(text),
    content: text,
    category,
    folderId: folderId as number | null,
  };
}

export function checkFolderName(input: unknown): { name: string } | { error: string } {
  const name = typeof input === "string" ? oneLine(input) : "";
  if (!name) return { error: "Type a name first." };
  return name.length > MAX_FOLDER_NAME
    ? { error: `Use at most ${MAX_FOLDER_NAME} characters.` }
    : { name };
}

export const canStudy = (content: string) => content.trim().length >= MIN_STUDY_LENGTH;

const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/;
/** $$...$$, $x$ or $ x $, or a dollar sign that is only money, as in "$5 and $7". */
const DOLLARS = /\$\$[\s\S]*?\$\$|\$(?! )[^$\n]*(?<=[^\s$])\$(?!\d)|\$ [^$\n]+ \$(?!\d)|\\?\$/g;

/**
 * A note as Markdown to show or download. Learners expect a new line where they pressed Enter,
 * and Markdown would join the lines. Dollar signs that are money must not become formulas.
 */
export function noteMarkdown(content: string): string {
  return content
    .split(CODE)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part
            .replace(DOLLARS, (found) => (found === "$" ? "\\$" : found))
            .replace(/([^\s])[ \t]*(?=\n[^\n])/g, "$1  "),
    )
    .join("");
}

/** The words of a Markdown text, without the signs that would show as clutter in a list. */
export function plainSnippet(text: string): string {
  return text
    .replace(DOLLARS, (found) =>
      found.endsWith("$") && found.length > 2 ? found.replace(/\$/g, "") : "$",
    )
    .replace(/\*\*|__|`+|^\s*(?:#+|[-*+]|>)\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const FORMATS = ["heading", "bold", "list", "formula"] as const;
export type Format = (typeof FORMATS)[number];

const AROUND = {
  bold: { sign: "**", sample: "bold words" },
  formula: { sign: "$", sample: "x^2" },
};
const LINE_START = { heading: "## ", list: "- " };

/**
 * What a formatting button does to the selected part of a text: replace `from` to `to` with
 * `text`, then select `select`. Pressing it again takes the signs of a line away.
 */
export function format(value: string, start: number, end: number, kind: Format) {
  if (kind === "bold" || kind === "formula") {
    const { sign, sample } = AROUND[kind];
    const inside = value.slice(start, end) || sample;
    const at = start + sign.length;
    return {
      from: start,
      to: end,
      text: `${sign}${inside}${sign}`,
      select: [at, at + inside.length] as const,
    };
  }
  const sign = LINE_START[kind];
  const from = value.lastIndexOf("\n", start - 1) + 1;
  const next = value.indexOf("\n", end);
  const to = next === -1 ? value.length : next;
  const lines = value.slice(from, to).split("\n");
  const isOn = lines.every((line) => line.startsWith(sign));
  const text = lines
    .map((line) => (isOn ? line.slice(sign.length) : line.startsWith(sign) ? line : sign + line))
    .join("\n");
  return { from, to, text, select: [from + text.length, from + text.length] as const };
}
