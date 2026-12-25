import type { BlockContent, DefinitionContent, PhrasingContent, RootContent } from "mdast";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { cleanDiagram } from "@/lib/diagram-text";
import { parseGraph } from "@/lib/function-graph";
import { graphPicture } from "@/lib/graph-layout";
import { parseParts, partsPicture } from "@/lib/labelled-diagram";
import { withDollarMath } from "@/lib/math-text";
import { toDrawing, type Drawing } from "@/lib/picture";
import { parseTimeline } from "@/lib/timeline";
import { isRtl } from "./direction";
import { readMath, type MathNode } from "./math";

/**
 * What a file holds, before it becomes a PDF or a Word file. Answers are read with the same
 * Markdown rules as on the site. Links and pictures in them are dropped, as there.
 */
export type Inline =
  | { t: "text"; v: string; b?: boolean; i?: boolean; s?: boolean }
  | { t: "code"; v: string }
  | { t: "math"; m: MathNode }
  /** One of the team's trusted links; never one from an answer. */
  | { t: "link"; v: string; href: string }
  | { t: "break" };

export type Block =
  | { t: "heading"; level: 1 | 2 | 3; c: Inline[]; rtl: boolean }
  | { t: "text"; c: Inline[]; rtl: boolean }
  | { t: "small"; v: string }
  /** What the learner asked. */
  | { t: "question"; blocks: Block[] }
  | { t: "quote"; blocks: Block[] }
  | { t: "list"; start: number | null; items: Block[][]; rtl: boolean }
  /** Choices A to D of a quiz question, or empty lines to write on. */
  | { t: "choices"; items: Block[][] }
  | { t: "lines"; count: number }
  | { t: "code"; v: string }
  | { t: "math"; m: MathNode }
  | {
      t: "table";
      align: ("left" | "center" | "right")[];
      head: Inline[][];
      rows: Inline[][][];
      rtl: boolean;
    }
  | { t: "rule" }
  /** An SVG. The size is in points, fitted to the page. */
  | { t: "picture"; svg: string; width: number; height: number; about: string }
  /** Mermaid. drawDiagrams() puts a picture in its place. */
  | { t: "diagram"; code: string }
  | { t: "page" };

export const text = (v: string): Inline => ({ t: "text", v });
export const paragraph = (v: string): Block => ({ t: "text", c: [text(v)], rtl: isRtl(v) });
export const heading = (level: 1 | 2 | 3, v: string): Block => ({
  t: "heading",
  level,
  c: [text(v)],
  rtl: isRtl(v),
});

const boldLine = (v: string): Block => ({
  t: "text",
  c: [{ t: "text", v, b: true }],
  rtl: isRtl(v),
});

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);

export function readMarkdown(markdown: string): Block[] {
  return read(parser.parse(withDollarMath(markdown)).children, 0);
}

/** Lists inside lists and so on. Deeper than this, only the words are kept. */
const MAX_DEPTH = 6;

type Node = RootContent | BlockContent | DefinitionContent;
const read = (nodes: Node[], depth: number): Block[] =>
  nodes.flatMap((node) => (depth > MAX_DEPTH ? [paragraph(plain(node))] : block(node, depth)));

type Style = { b?: boolean; i?: boolean; s?: boolean };

function block(node: Node, depth: number): Block[] {
  switch (node.type) {
    case "heading":
      return [
        {
          t: "heading",
          level: node.depth <= 2 ? 2 : 3,
          c: inline(node.children),
          rtl: isRtl(plain(node)),
        },
      ];
    case "paragraph": {
      // A formula on a line of its own is drawn large.
      const [only, ...others] = node.children;
      if (only?.type === "inlineMath" && others.length === 0) return [displayMath(only.value)];
      return [{ t: "text", c: inline(node.children), rtl: isRtl(plain(node)) }];
    }
    case "blockquote":
      return [{ t: "quote", blocks: read(node.children, depth + 1) }];
    case "list":
      return [
        {
          t: "list",
          start: node.ordered ? (node.start ?? 1) : null,
          items: node.children.map((item) => read(item.children, depth + 1)),
          rtl: isRtl(plain(node)),
        },
      ];
    case "code":
      if (node.lang === "graph") return graph(node.value);
      if (node.lang === "parts") return labelled(node.value);
      if (node.lang === "mermaid") return mermaid(node.value);
      return [{ t: "code", v: node.value }];
    case "math":
      return [displayMath(node.value)];
    case "table": {
      const [head, ...rows] = node.children.map(({ children }) =>
        children.map((cell) => inline(cell.children)),
      );
      return [
        {
          t: "table",
          align: head.map((_, index) => node.align?.[index] ?? "left"),
          head,
          // Rows can be shorter or longer than the heading.
          rows: rows.map((cells) => head.map((_, index) => cells[index] ?? [])),
          rtl: isRtl(plain(node)),
        },
      ];
    }
    case "thematicBreak":
      return [{ t: "rule" }];
    case "html":
      return [paragraph(node.value)];
    default:
      return [];
  }
}

function displayMath(tex: string): Block {
  const math = readMath(tex, true);
  return math ? { t: "math", m: math } : { t: "code", v: tex };
}

function inline(nodes: PhrasingContent[], style: Style = {}): Inline[] {
  return nodes.flatMap((node): Inline[] => {
    switch (node.type) {
      case "text":
        return [{ t: "text", v: node.value.replace(/\s*\n\s*/g, " "), ...style }];
      case "html":
        return [{ t: "text", v: node.value, ...style }];
      case "strong":
        return inline(node.children, { ...style, b: true });
      case "emphasis":
        return inline(node.children, { ...style, i: true });
      case "delete":
        return inline(node.children, { ...style, s: true });
      case "link":
      case "linkReference":
        return inline(node.children, style);
      case "inlineCode":
        return [{ t: "code", v: node.value }];
      case "inlineMath": {
        const math = readMath(node.value, false);
        return [math ? { t: "math", m: math } : { t: "code", v: node.value }];
      }
      case "break":
        return [{ t: "break" }];
      default:
        return [];
    }
  });
}

function plain(node: object): string {
  if ("value" in node && typeof node.value === "string") return node.value;
  return "children" in node && Array.isArray(node.children)
    ? node.children.map(plain).join(" ")
    : "";
}

/** What fits on a page, in points. */
const MAX_WIDTH = 400;
const MAX_HEIGHT = 560;

/** `width` and `height` are as on the screen, in pixels. */
export function picture({ svg, width, height }: Drawing, about: string): Block {
  const scale = Math.min(0.75, MAX_WIDTH / width, MAX_HEIGHT / height);
  return {
    t: "picture",
    svg,
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    about,
  };
}

function graph(source: string): Block[] {
  const spec = parseGraph(source);
  if (!spec) return [];
  const functions = spec.functions.map(({ label }) => `y = ${label}`).join(", ");
  return [
    ...(spec.title ? [boldLine(spec.title)] : []),
    picture(toDrawing(graphPicture(spec)), `Graph of ${functions}`),
  ];
}

/** The numbers in the drawing are those of the list below it. */
function labelled(source: string): Block[] {
  const spec = parseParts(source);
  if (!spec) return [];
  return [
    ...(spec.title ? [boldLine(spec.title)] : []),
    picture(toDrawing(partsPicture(spec)), `Drawing of ${spec.labels.join(", ")}`),
    {
      t: "list",
      start: 1,
      items: spec.labels.map((label) => [paragraph(label)]),
      rtl: isRtl(spec.labels[0]),
    },
  ];
}

/** Timelines are only words, so they need no picture. */
function mermaid(source: string): Block[] {
  const timeline = parseTimeline(cleanDiagram(source) ?? "");
  if (!timeline) return [{ t: "diagram", code: source.trim() }];
  return [
    ...(timeline.title ? [heading(3, timeline.title)] : []),
    ...timeline.sections.flatMap(({ name, periods }): Block[] => [
      ...(name ? [boldLine(name)] : []),
      {
        t: "list",
        start: null,
        items: periods.map(({ period, events }) => [
          {
            t: "text",
            c: [
              { t: "text", v: period, b: true },
              ...(events.length > 0 ? [text(`: ${events.join("; ")}`)] : []),
            ],
            rtl: isRtl(period),
          },
        ]),
        rtl: isRtl(periods[0]?.period ?? ""),
      },
    ]),
  ];
}
