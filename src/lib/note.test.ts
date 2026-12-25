import { describe, expect, it } from "vitest";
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
} from "./note";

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
