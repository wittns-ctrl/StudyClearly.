import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { cleanDiagram, MAX_DIAGRAM_LENGTH } from "@/lib/diagram-text";
import type { Drawing } from "@/lib/picture";
import { picture, type Block } from "./blocks";
import type { StudyFile } from "./documents";

// Draws the Mermaid diagrams of a file on the server, with fixed colours and our own font. On the
// screen the browser draws them: src/components/chat/draw-mermaid.ts.

/** A diagram takes some milliseconds. This stops a file made to keep the server busy. */
const MAX_TIME = 3_000;
const SCREEN_WIDTH = 640;
const NOT_DRAWN = "Diagram. Open Sage to see it drawn.";

let loading: Promise<(typeof import("mermaid"))["default"]> | null = null;

function loadMermaid() {
  loading ??= import("mermaid").then(({ default: mermaid }) => {
    const widths = path.join(process.cwd(), "assets", "noto-sans-widths.json");
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "stricter",
      theme: "neutral",
      maxTextSize: MAX_DIAGRAM_LENGTH,
      // The programs that make the files cannot read colours from CSS variables.
      output: { cssVariables: false },
      // Measures words with a table of our font, because a server has no screen.
      deterministic: true,
      fontTables: [JSON.parse(readFileSync(widths, "utf8"))],
      fontFamily: "Noto Sans",
      themeVariables: { fontFamily: "Noto Sans" },
    });
    return mermaid;
  });
  return loading;
}

async function drawMermaid(code: string, id: string): Promise<Drawing | null> {
  const text = cleanDiagram(code);
  if (!text) return null;
  try {
    const mermaid = await loadMermaid();
    const { svg, width, height } = await mermaid.render(id, text, {
      availableWidth: SCREEN_WIDTH,
    });
    // It fills its place on a web page. A file needs a size.
    const sized = svg.replace(/^<svg [^>]*>/, (tag) =>
      tag.replace(/ width="[^"]*"/, ` width="${width}" height="${height}"`),
    );
    return { svg: sized, width, height };
  } catch (error) {
    console.warn("A diagram is left out of a file:", error);
    return null;
  }
}

/** Puts the drawings in their places. A diagram that cannot be drawn gets a note instead. */
export async function drawDiagrams(file: StudyFile): Promise<StudyFile> {
  let count = 0;
  const start = performance.now();

  const drawAll = async (blocks: Block[]): Promise<Block[]> => {
    const done: Block[] = [];
    for (const block of blocks) done.push(await draw(block));
    return done;
  };
  const draw = async (block: Block): Promise<Block> => {
    if (block.t === "diagram") {
      count += 1;
      const drawing =
        performance.now() - start < MAX_TIME
          ? await drawMermaid(block.code, `diagram-${count}`)
          : null;
      return drawing ? picture(drawing, "Diagram") : { t: "small", v: NOT_DRAWN };
    }
    if (block.t === "question" || block.t === "quote") {
      return { ...block, blocks: await drawAll(block.blocks) };
    }
    if (block.t === "list" || block.t === "choices") {
      const items: Block[][] = [];
      for (const item of block.items) items.push(await drawAll(item));
      return { ...block, items };
    }
    return block;
  };

  return { ...file, blocks: await drawAll(file.blocks) };
}
