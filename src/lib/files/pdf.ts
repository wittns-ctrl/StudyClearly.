import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NodeCompiler, type NodeTypstDocument } from "@myriaddreamin/typst-ts-node-compiler";
import type { StudyFile } from "./documents";
import { toPng } from "./raster";

// Typst makes the PDF from assets/file.typ, with fonts for many alphabets in assets/fonts.
// next.config.ts names both, so that they are put online with the site.
const ASSETS = path.join(process.cwd(), "assets");
/** More than fits on the first page. */
const PREVIEW_BLOCKS = 40;

let ready: { compiler: NodeCompiler; template: string } | null = null;

/** Reading the fonts takes a moment, so it is done once. */
function getCompiler() {
  ready ??= {
    compiler: NodeCompiler.create({ fontArgs: [{ fontPaths: [path.join(ASSETS, "fonts")] }] }),
    template: readFileSync(path.join(ASSETS, "file.typ"), "utf8"),
  };
  return ready;
}

function compile(file: StudyFile): { compiler: NodeCompiler; document: NodeTypstDocument } {
  const { compiler, template } = getCompiler();
  // It remembers earlier files to be fast, which would slowly fill the memory.
  compiler.evictCache(5);
  const compiled = compiler.compile({
    mainFileContent: template,
    inputs: { doc: JSON.stringify(file) },
  });
  if (!compiled.result) {
    const problems = compiled.takeDiagnostics()?.shortDiagnostics ?? [];
    throw new Error(`Typst could not make the file: ${JSON.stringify(problems).slice(0, 500)}`);
  }
  return { compiler, document: compiled.result };
}

export function toPdf(file: StudyFile): Buffer {
  const { compiler, document } = compile(file);
  return compiler.pdf(document);
}

/** Wide enough to be sharp on a phone, where it is shown at about a third of this. */
const PREVIEW_WIDTH = 1000;
/** In Typst's SVG, every page after the first starts with a white sheet that hides the first. */
const LATER_PAGES =
  /\n {4}<path class="typst-shape"[^>]*\/>\n {4}<g transform=[\s\S]*?\n {4}<\/g>(?=\n)/g;

/** A drawing in Typst's SVG. Words in an image inside an image would not be drawn. */
const IMAGES =
  /<image( transform="[^"]*")?[^>]*href="data:image\/svg\+xml;base64,([^"]+)" width="([\d.]+)" height="([\d.]+)"[^>]*\/>/g;

const placeDrawings = (page: string) =>
  page.replace(IMAGES, (_, transform = "", data, width, height) => {
    const drawing = Buffer.from(data, "base64")
      .toString("utf8")
      .replace(/^<svg [^>]*>/, (tag) =>
        tag.replace(/ width="[^"]*" height="[^"]*"/, ` width="${width}" height="${height}"`),
      );
    return `<g${transform}>${drawing}</g>`;
  });

/** The first page as a PNG in base64, and how many pages there are. */
export function toPreview(file: StudyFile): { pages: number; png: string } {
  const { compiler, document } = compile(file);
  const pages = document.numOfPages;
  const start =
    file.blocks.length > PREVIEW_BLOCKS
      ? compile({ ...file, blocks: file.blocks.slice(0, PREVIEW_BLOCKS) }).document
      : document;
  // All pages are drawn below each other; keep the first one.
  const svg = compiler
    .plainSvg(start)
    .replace(LATER_PAGES, "")
    .replace(/viewBox="0 0 ([\d.]+) ([\d.]+)" width="[^"]*" height="[^"]*"/, (_, width, height) => {
      const page = Number(height) / start.numOfPages;
      return `viewBox="0 0 ${width} ${page}" width="${width}" height="${page}"`;
    });
  // Not the SVG itself: phones do not have our fonts, which drawings need.
  return { pages, png: toPng(placeDrawings(svg), PREVIEW_WIDTH).toString("base64") };
}
