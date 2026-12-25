import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NodeCompiler, type NodeTypstDocument } from "@myriaddreamin/typst-ts-node-compiler";
import type { StudyFile } from "./documents";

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

/** The first page as a picture, and how many pages there are. */
export function toPreview(file: StudyFile): { pages: number; svg: string } {
  const { compiler, document } = compile(file);
  const pages = document.numOfPages;
  const start =
    file.blocks.length > PREVIEW_BLOCKS
      ? compile({ ...file, blocks: file.blocks.slice(0, PREVIEW_BLOCKS) }).document
      : document;
  // All pages are drawn below each other; show the first one.
  const svg = compiler
    .plainSvg(start)
    .replace(/viewBox="0 0 ([\d.]+) ([\d.]+)" width="[^"]*" height="[^"]*"/, (_, width, height) => {
      const page = Number(height) / start.numOfPages;
      return `viewBox="0 0 ${width} ${page}" width="${width}" height="${page}"`;
    });
  return { pages, svg };
}
