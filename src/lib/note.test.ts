import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readMarkdown } from "@/lib/files/blocks";
import { plainText } from "@/lib/files/plain";
import {
  canStudy,
  checkFolderName,
  format,
  MAX_NOTE_LENGTH,
  noteMarkdown,
  plainSnippet,
  readNote,
  titleFrom,
  type Format,
  type NoteText,
} from "./note";
import type { SaveNoteReply, SaveNoteRequest } from "./note-client";
import { NoteSaver, type NoteSaving } from "./note-saver";

describe("reading a note", () => {
  const note = { title: " My  note ", content: "Text\n", category: "sciences", folderId: null };

  it("cleans the title and leaves the text alone", () => {
    expect(readNote(note)).toEqual({ ...note, title: "My note" });
  });
  it("gives a note without a title its first line", () => {
    expect(readNote({ ...note, title: " ", content: "\n\n## **Cells** $x$\nmore" })?.title).toBe(
      "Cells x",
    );
    expect(readNote({ ...note, title: "", content: "" })?.title).toBe("Untitled note");
    expect(titleFrom("a".repeat(300))).toHaveLength(120);
  });
  it("refuses what does not fit", () => {
    expect(readNote({ ...note, category: "cooking" })).toBeNull();
    expect(readNote({ ...note, content: "a".repeat(MAX_NOTE_LENGTH + 1) })).toBeNull();
    expect(readNote({ ...note, title: "a".repeat(121) })).toBeNull();
    expect(readNote({ ...note, folderId: "1" })).toBeNull();
    expect(readNote({ ...note, content: 5 })).toBeNull();
    expect(readNote({ ...note, content: "a\0b" })?.content).toBe("ab");
  });
  it("checks folder names", () => {
    expect(checkFolderName(" Chapter \n 3 ")).toEqual({ name: "Chapter 3" });
    expect(checkFolderName(" ")).toHaveProperty("error");
    expect(checkFolderName("a".repeat(61))).toHaveProperty("error");
  });
  it("needs some words to study from", () => {
    expect(canStudy("Cells   " + " ".repeat(90))).toBe(false);
    expect(canStudy("Plants make their own food from light, water and carbon dioxide.")).toBe(true);
  });
});

describe("showing a note", () => {
  const shown = (content: string) => JSON.stringify(readMarkdown(noteMarkdown(content)));

  it("keeps the learner's lines", () => {
    expect(shown("one\ntwo")).toContain('"break"');
    expect(shown("one\n\ntwo")).not.toContain('"break"');
    expect(noteMarkdown("```\na\nb\n```")).toBe("```\na\nb\n```");
  });
  it("still reads lists, headings and tables", () => {
    const types = readMarkdown(
      noteMarkdown("# Plants\n- leaf\n- root\n\n| a | b |\n|---|---|\n| 1 | 2 |"),
    ).map(({ t }) => t);
    expect(types).toEqual(["heading", "list", "table"]);
  });
  it("tells money from formulas", () => {
    expect(noteMarkdown("It costs $5 and $7")).toBe("It costs \\$5 and \\$7");
    expect(noteMarkdown("I have $5")).toBe("I have \\$5");
    expect(noteMarkdown("a \\$5 note")).toBe("a \\$5 note");
    for (const math of ["$x$", "so $5x + 1$ is", "$ x^2 $", "$$\nx\n$$", "$a$ and $b$"]) {
      expect(noteMarkdown(math).replace(/ {2}\n/g, "\n")).toBe(math);
    }
  });
  it("shows formulas over several lines", () => {
    expect(shown("$$\nx^2\n+ 1\n$$")).toContain('"t":"math"');
  });
  it("makes clean snippets", () => {
    expect(plainSnippet("## Cells\n- **thin** `wall`\n> 5 > 3")).toBe("Cells thin wall 5 > 3");
    expect(plainText(noteMarkdown("**Hi**"))).toBe("Hi");
    expect(plainSnippet("It costs $5 or $7, so $x$ and $$y^2$$")).toBe(
      "It costs $5 or $7, so x and y^2",
    );
  });
});

describe("the formatting buttons", () => {
  function press(value: string, start: number, end: number, kind: Format) {
    const { from, to, text, select } = format(value, start, end, kind);
    const result = value.slice(0, from) + text + value.slice(to);
    return [result, result.slice(...select)];
  }
  it("puts signs around the selected words, or an example", () => {
    expect(press("a cell b", 2, 6, "bold")).toEqual(["a **cell** b", "cell"]);
    expect(press("so ", 3, 3, "formula")).toEqual(["so $x^2$", "x^2"]);
  });
  it("starts lines with a sign, and takes it away again", () => {
    expect(press("one\ntwo\nthree", 5, 5, "heading")[0]).toBe("one\n## two\nthree");
    expect(press("one\ntwo\nthree", 1, 6, "list")[0]).toBe("- one\n- two\nthree");
    expect(press("- one\n- two", 1, 9, "list")[0]).toBe("one\ntwo");
    expect(press("- one\ntwo", 0, 9, "list")[0]).toBe("- one\n- two");
    expect(press("", 0, 0, "list")[0]).toBe("- ");
  });
});

describe("saving while writing", () => {
  const note = (content: string): NoteText => ({
    title: "T",
    content,
    category: "general",
    folderId: null,
  });
  let sent: SaveNoteRequest[];
  let replies: SaveNoteReply[];
  let states: NoteSaving[];
  let slow: (() => void) | null;
  const start = (version: string | null = null) =>
    new NoteSaver(
      { id: "note", version },
      async (request) => {
        sent.push(request);
        if (slow) await new Promise<void>((resolve) => (slow = resolve));
        return replies.shift() ?? { ok: true };
      },
      (saving) => states.push(saving),
    );
  const LOST = { code: "failed", error: "" } as const;

  beforeEach(() => {
    vi.useFakeTimers();
    sent = [];
    replies = [];
    states = [];
    slow = null;
  });
  afterEach(() => vi.useRealTimers());

  it("waits for a pause in the typing", async () => {
    const saver = start();
    saver.change(note("a"));
    await vi.advanceTimersByTimeAsync(800);
    saver.change(note("ab"));
    await vi.advanceTimersByTimeAsync(800);
    expect(sent).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(800);
    expect(sent.map(({ content }) => content)).toEqual(["ab"]);
    expect(sent[0]).toMatchObject({ isNew: true, known: [] });
    expect(saver.hasUnsaved).toBe(false);
    expect(states.at(-1)).toEqual({ state: "saved" });
  });

  it("knows its own version after a save", async () => {
    const saver = start("v0");
    saver.change(note("a"));
    await saver.flush();
    saver.change(note("b"));
    await saver.flush();
    expect(sent[0]).toMatchObject({ isNew: false, known: ["v0"] });
    expect(sent[1].known).toEqual([sent[0].version]);
  });

  it("tries again by itself, with the same version for the same words", async () => {
    replies = [LOST, LOST];
    const saver = start();
    saver.change(note("a"));
    expect(await saver.flush()).toBe(false);
    expect(states.at(-1)).toEqual({ state: "failed" });
    await vi.advanceTimersByTimeAsync(6_000);
    expect(sent[1].version).toBe(sent[0].version);
    saver.change(note("ab"));
    expect(await saver.flush()).toBe(true);
    // Either of the lost saves may have arrived.
    expect(sent[2]).toMatchObject({ isNew: true, known: [sent[0].version] });
  });

  it("never sends two at once, and saves what was typed meanwhile", async () => {
    slow = () => {};
    const saver = start();
    saver.change(note("a"));
    await vi.advanceTimersByTimeAsync(1_200);
    saver.change(note("ab"));
    await vi.advanceTimersByTimeAsync(1_200);
    expect(sent).toHaveLength(1);
    const done = slow;
    slow = null;
    done();
    expect(await saver.flush()).toBe(true);
    expect(sent.map(({ content }) => content)).toEqual(["a", "ab"]);
    expect(sent[1].known).toEqual([sent[0].version]);
  });

  it("does not wait when the page is closed", async () => {
    slow = () => {};
    const saver = start("v0");
    saver.change(note("a"));
    void saver.flush();
    saver.change(note("ab"));
    saver.leave();
    expect(sent.map(({ content }) => content)).toEqual(["a", "ab"]);
    expect(sent[1].known).toEqual(["v0", sent[0].version]);
  });

  it("stops when the note was changed elsewhere, and can keep the words", async () => {
    replies = [{ code: "changed", error: "Changed" }];
    const saver = start("v0");
    saver.change(note("mine"));
    expect(await saver.flush()).toBe(false);
    expect(states.at(-1)).toMatchObject({ state: "stopped", code: "changed" });
    saver.change(note("mine too"));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent).toHaveLength(1);
    saver.keepAsNew();
    expect(await saver.flush()).toBe(true);
    expect(sent[1]).toMatchObject({ isNew: true, known: [], content: "mine too" });
    expect(sent[1].noteId).not.toBe("note");
  });

  it("remembers only so many versions while offline", async () => {
    replies = Array.from({ length: 80 }, () => LOST);
    const saver = start("v0");
    for (let count = 0; count < 80; count += 1) {
      saver.change(note(`${count}`));
      await saver.flush();
    }
    const last = sent.at(-1)!;
    expect(last.known).toHaveLength(60);
    expect(last.known[0]).toBe("v0");
    expect(last.known.at(-1)).toBe(sent.at(-2)!.version);
  });
});
