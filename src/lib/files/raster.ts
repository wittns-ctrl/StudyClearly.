import "server-only";
import { readdirSync } from "node:fs";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";

const FONTS = path.join(process.cwd(), "assets", "fonts");
let fontFiles: string[] | null = null;

/** Regular letters come first, because the first font that has a letter is used for it. */
function getFonts() {
  fontFiles ??= readdirSync(FONTS)
    .filter((name) => name.endsWith(".ttf"))
    .sort((a, b) => Number(b.includes("Regular")) - Number(a.includes("Regular")))
    .map((name) => path.join(FONTS, name));
  return fontFiles;
}

/** Turns a drawing or a page into a PNG, with the same fonts as in the PDF. */
export function toPng(svg: string, width: number): Buffer {
  const drawing = new Resvg(svg, {
    background: "#ffffff",
    fitTo: { mode: "width", value: Math.round(width) },
    font: {
      loadSystemFonts: false,
      fontFiles: getFonts(),
      defaultFontFamily: "Noto Sans",
      sansSerifFamily: "Noto Sans",
    },
  });
  return Buffer.from(drawing.render().asPng());
}
