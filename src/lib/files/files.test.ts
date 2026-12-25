import mammoth from "mammoth";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";
import type { Message } from "@/lib/chats";
import type { Quiz } from "@/lib/quiz";
import { defaultLink } from "@/lib/trusted-links";
import { readMarkdown } from "./blocks";
import { toCsv } from "./csv";
import { answerFile, chatFile, fileName, quizFile, type StudyFile } from "./documents";
import { drawDiagrams } from "./drawings";
import { readMath } from "./math";
import { toPdf, toPreview } from "./pdf";
import { asksForFile } from "./request";
import { plainText } from "./plain";
import { toWord } from "./word";
import { toWordMath } from "./word-math";

const DAY = "2026-12-25";
const link = defaultLink("sciences");
const message = (id: number, more: Partial<Message>): Message => ({
  id,
  role: "assistant",
  content: "",
  sourceId: null,
  quickFix: null,
  links: [],
  ...more,
});
const file = (markdown: string): StudyFile => ({
  title: "Test",
  about: "General",
  blocks: readMarkdown(markdown),
});
const wordText = async (made: StudyFile) =>
  (await mammoth.extractRawText({ buffer: await toWord(made) })).value;

const FORMULAS = [
  "\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}",
  "\\int_0^1 x\\,dx",
  "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}",
  "\\lim_{x\\to0}\\frac{\\sin x}{x}",
  "\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}",
  "|x|=\\begin{cases}x&\\text{if }x\\ge0\\\\-x\\end{cases}",
  "\\begin{aligned}2x+3&=7\\\\x&=2\\end{aligned}",
  "\\vec{F}\\cdot\\hat{n}\\,\\overline{AB}\\,\\underbrace{a+b}_{c}",
  "\\mathrm{CO_2}\\xrightarrow{\\text{heat}}\\mathbb{R}\\mathbf{v}\\mathcal{L}",
  "\\boxed{E=mc^2}\\cancel{x}\\binom{n}{k}\\sqrt[3]{x}",
  "\\left(\\frac12\\right)\\left\\{x\\right.",
  "a<b>c\\&\\%",
];

describe("formulas", () => {
  it.each(FORMULAS)("%s goes into a PDF and Word", async (tex) => {
    for (const display of [true, false]) expect(readMath(tex, display)).not.toBeNull();
    const made = file(`Inline $${tex}$ here.\n\n$$\n${tex}\n$$`);
    expect(toPdf(made).subarray(0, 5).toString()).toBe("%PDF-");
    expect(await wordText(made)).toContain("Inline");
    // Every tag Word gets is closed again, in the right order.
    const open: string[] = [];
    for (const [, end, name, empty] of toWordMath(readMath(tex, true)!, true).matchAll(
      /<(\/?)([\w:]+)[^<>]*?(\/?)>/g,
    )) {
      if (end) expect(open.pop()).toBe(name);
      else if (!empty) open.push(name);
    }
    expect(open).toEqual([]);
  });

  it("shows a formula that cannot be read as it was written", () => {
    expect(readMath("\\frac{1", false)).toBeNull();
    expect(readMarkdown("$\\frac{1$")).toEqual([{ t: "code", v: "\\frac{1" }]);
    expect(readMarkdown("So $\\frac{1$.")).toMatchObject([
      { c: [{ v: "So " }, { t: "code", v: "\\frac{1" }, { v: "." }] },
    ]);
  });
});

describe("answers in files", () => {
  it("keeps tables, code, lists and every alphabet", async () => {
    const markdown = [
      "Où est l'œuvre? Ibihumbi. Привет. 水的循环。 안녕. नमस्ते. ሰላም.",
      "| Word | Meaning |\n|---|---:|\n| **eau** | water |",
      "```python\ndef f(x):\n    return x < 2 & 3\n```",
      "1. One\n   - inner\n2. Two",
      "مرحبا بالعالم",
    ].join("\n\n");
    const text = await wordText(file(markdown));
    for (const part of ["Où est l'œuvre? Ibihumbi. Привет. 水的循环。 안녕. नमस्ते. ሰላም."]) {
      expect(text).toContain(part);
    }
    for (const part of ["eau", "    return x < 2 & 3", "inner", "Two", "مرحبا بالعالم"]) {
      expect(text).toContain(part);
    }
    expect(readMarkdown(markdown).at(-1)).toMatchObject({ rtl: true });
    expect((await PDFDocument.load(toPdf(file(markdown)))).getPageCount()).toBe(1);
  });

  it("never runs what an answer says, and drops its links and pictures", async () => {
    const made = file(
      '#set page(fill: red) #panic("x") `#read("/etc/passwd")` [site](https://bad.example) ![p](https://bad.example/a.png) <script>',
    );
    const text = await wordText(made);
    expect(text).toContain('#set page(fill: red) #panic("x") #read("/etc/passwd") site');
    expect(JSON.stringify(made)).not.toContain("bad.example");
    expect(toPdf(made).length).toBeGreaterThan(1000);
  });

  it("previews the first page, whatever the length", () => {
    const words = "Water moves from the sea to the sky and back again. ".repeat(12);
    const size = (paragraphs: number) => {
      const { pages, png } = toPreview(file(Array(paragraphs).fill(words).join("\n\n")));
      return { pages, bytes: Buffer.from(png, "base64").length };
    };
    const [short, long] = [size(3), size(30)];
    expect(short.pages).toBe(1);
    expect(long.pages).toBeGreaterThan(1);
    // The first page is full, so its picture must hold more than that of a short file.
    expect(long.bytes).toBeGreaterThan(short.bytes);
  });

  it("shows the words inside drawings in the preview", () => {
    const size = (formula: string) =>
      toPreview(file(`\`\`\`graph\n{"functions":["${formula}"]}\n\`\`\``)).png.length;
    // The same line, but with a longer formula under it.
    expect(size("x + 0 + 0 + 0 + 0 + 0")).toBeGreaterThan(size("x") + 500);
  });

  it("survives absurd nesting", async () => {
    const made = file(
      [">".repeat(400) + " deep", `$${"\\sqrt{".repeat(80)}x${"}".repeat(80)}$`].join("\n\n"),
    );
    expect(toPdf(made).length).toBeGreaterThan(1000);
    expect(await wordText(made)).toContain("deep");
  });

  it("draws graphs, labelled diagrams and flowcharts, and writes timelines out", async () => {
    const parts = {
      title: "An egg",
      parts: [
        { label: "Shell", shape: "oval", at: [50, 38], size: [60, 70], color: "brown" },
        { label: "Yolk & more", shape: "oval", at: [50, 44], size: [26, 26], color: "yellow" },
      ],
    };
    const made = await drawDiagrams(
      file(
        [
          '```graph\n{"functions":["x^2"], "title": "A curve"}\n```',
          `\`\`\`parts\n${JSON.stringify(parts)}\n\`\`\``,
          "1. In a list:\n\n   ```mermaid\n   flowchart TD\n   A[Eau é]-->B[水]\n   ```",
          "```mermaid\ntimeline\ntitle Rome\n753 BC : Founded\n```",
        ].join("\n\n"),
      ),
    );
    const drawn = JSON.stringify(made).match(/"t":"picture"/g);
    expect(drawn).toHaveLength(3);
    // The makers of files cannot read colours from CSS variables.
    expect(JSON.stringify(made)).not.toContain("var(");
    expect(toPdf(made).length).toBeGreaterThan(5000);
    const { value } = await mammoth.convertToHtml({ buffer: await toWord(made) });
    expect(value.match(/<img [^>]*src="data:image\/png/g)).toHaveLength(3);
    expect(value).toContain('alt="Graph of y = x^2"');
    for (const word of ["A curve", "An egg", "Shell", "Yolk &amp; more", "753 BC", "Founded"]) {
      expect(value).toContain(word);
    }
  });

  it("says where to see a diagram that cannot be drawn", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const made = await drawDiagrams(
      file("```mermaid\nflowchart TD\nA[[[ broken\n```\n\n```mermaid\ngantt\nx\n```\n\nThe end."),
    );
    const text = await wordText(made);
    expect(text.match(/Diagram\. Open Sage/g)).toHaveLength(2);
    expect(text).toContain("The end.");
  });
});

describe("what a file holds", () => {
  const messages = [
    message(1, { role: "user", content: "What is water?\nExplain it." }),
    message(2, { content: "H2O.", sourceId: 1, links: [link] }),
    message(3, { content: "Wet stuff.", sourceId: 2, quickFix: "simpler", links: [link] }),
  ];
  const chat = { title: "Water", category: "sciences", messages, day: DAY };

  it("names an answer after its question, also after a quick fix", async () => {
    const made = answerFile(chat, 3)!;
    expect(made.title).toBe("What is water?");
    expect(made.about).toBe("Sciences · 25 December 2026");
    const text = await wordText(made);
    expect(text).toContain("Explain it.");
    expect(text).toContain("Wet stuff.");
    expect(text).not.toContain("H2O.");
    expect(answerFile(chat, 1)).toBeNull();
    expect(answerFile(chat, 99)).toBeNull();
  });

  it("puts a whole chat in order, with each link once", async () => {
    const text = await wordText(chatFile(chat));
    const places = ["Water", "Explain it.", "H2O.", "Simpler", "Wet stuff.", "Learn more"].map(
      (part) => text.indexOf(part),
    );
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(places).not.toContain(-1);
  });

  it("gives a quiz with or without its answers", async () => {
    const quiz: Pick<Quiz, "topic" | "questions"> = {
      topic: "Water",
      questions: [
        {
          type: "choice",
          question: "What is $H_2O$?",
          choices: ["Air", "Water", "Fire", "Earth"],
          answer: 1,
          explanation: "Because of its atoms.",
        },
        {
          type: "short",
          question: "Why?",
          answer: "Secret reason",
          accept: [],
          explanation: "So.",
        },
      ],
    };
    const without = await wordText(quizFile(quiz, null, DAY, false));
    expect(without).toContain("Earth");
    expect(without).not.toContain("Secret reason");
    expect(without).not.toContain("Because of its atoms.");
    const made = quizFile(quiz, null, DAY, true);
    const text = await wordText(made);
    expect(text).toContain("1. B. Water");
    expect(text).toContain("Secret reason");
    expect(toPreview(made).pages).toBe(2);
  });
});

it("makes clear file names that work everywhere", () => {
  expect(fileName("Quiz: What is H2O?", "pdf")).toBe("Sage - Quiz What is H2O.pdf");
  expect(fileName("Eau", "docx", "with answers")).toBe("Sage - Eau (with answers).docx");
  expect(fileName("../../a\u202egnp", "csv")).toBe("Sage - .. .. a gnp.csv");
  expect(fileName("???", "pdf")).toBe("Sage - Study notes.pdf");
  expect(fileName("水".repeat(200), "pdf").length).toBeLessThan(80);
});

it.each([
  ["Solve $ax^2+bx+c=0$", "Solve ax² + bx + c = 0"],
  ["$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$", "x = (−b ± √(b² − 4ac))/(2a)"],
  ["**Water** is $H_2O$", "Water is H₂O"],
  ["$2^{x+y}$ and $\\sqrt{x}$", "2^(x+y) and √x"],
  ["- one\n- `two`", "- one\n- two"],
])("writes %s as plain text", (markdown, text) => {
  expect(plainText(markdown)).toBe(text);
});

it("writes cards as a table that no spreadsheet runs or changes", () => {
  const csv = toCsv([
    { front: 'Say "hi", now', back: "Line 1\nLine 2" },
    { front: "=1+1", back: "-5" },
    { front: "-x", back: "é 水" },
  ]);
  expect(csv).toBe(
    '\ufeff"Front","Back"\r\n"Say ""hi"", now","Line 1\nLine 2"\r\n" =1+1","-5"\r\n" -x","é 水"\r\n',
  );
});

describe("asking for a file in the chat", () => {
  it.each([
    ["Give me this as a PDF", "pdf", false],
    ["please download it as word", "word", false],
    ["Can you turn this chat into a pdf?", "pdf", true],
    ["export the whole conversation to docx", "word", true],
    ["put this in a word document", "word", false],
    ["Donne-moi ça en PDF", "pdf", false],
    ["save the answer as pdf", "pdf", false],
  ])("%s", (question, format, whole) => {
    expect(asksForFile(question)).toEqual({ format, whole });
  });

  it.each([
    "What is a PDF?",
    "Make a PDF about volcanoes",
    "How do I save this file as a PDF in Python?",
    "What does this word mean?",
    "Give me a word that rhymes with this",
    "Explain it",
    "give me this\nas a pdf",
  ])("leaves a question alone: %s", (question) => {
    expect(asksForFile(question)).toBeNull();
  });
});
