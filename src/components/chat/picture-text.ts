import { isRtl } from "@/lib/files/direction";
import { escapeXml, svgUrl, type Drawing, type Picture } from "@/lib/picture";

// Puts words above and below a drawing, so that a saved picture says everything by itself.
// Only for the browser, which knows how wide words are.

export type TextLine = {
  /** Before the text, such as "1.". */
  mark?: string;
  text: string;
  bold?: boolean;
  /** Draws the dot and line of a timeline. */
  dot?: boolean;
};

const FONT = "system-ui, 'Noto Sans', sans-serif";
const PAD = 16;
const SIZE = 15;
const ROW = 21;

function wrap(text: string, width: number, font: string): string[] {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return [text];
  context.font = font;
  const rows: string[] = [];
  let row = "";
  // Chinese and Japanese have no spaces, so any letter can start a new line there.
  for (const word of text.split(/(?<=\s)|(?<=[\u3000-\u9fff\uff00-\uffef])/)) {
    if (row && context.measureText(row + word.trimEnd()).width > width) {
      rows.push(row.trimEnd());
      row = "";
    }
    row += word;
    while (context.measureText(row.trimEnd()).width > width && [...row].length > 1) {
      let end = [...row].length - 1;
      while (end > 1 && context.measureText([...row].slice(0, end).join("")).width > width)
        end -= 1;
      rows.push([...row].slice(0, end).join(""));
      row = [...row].slice(end).join("");
    }
  }
  if (row.trim()) rows.push(row.trimEnd());
  return rows;
}

export function withText(
  { width, height, inside }: Picture,
  title: string | undefined,
  lines: TextLine[],
): Picture {
  const full = width + 2 * PAD;
  let y = PAD;
  const parts: string[] = [];
  // Beside the words is room for a number or a dot, on the right for Arabic and Hebrew.
  const write = (text: string, indent: number, bold: boolean) => {
    const rtl = isRtl(text);
    const font = `${bold ? 700 : 400} ${SIZE}px ${FONT}`;
    for (const row of wrap(text, full - 2 * PAD - indent, font)) {
      y += ROW;
      parts.push(
        `<text x="${rtl ? full - PAD - indent : PAD + indent}" y="${y - 6}"${rtl ? ' direction="rtl"' : ""} font-family="${FONT}" font-size="${SIZE}"${bold ? ' font-weight="700"' : ""} fill="#1d2b22">${escapeXml(row)}</text>`,
      );
    }
  };
  if (title) {
    write(title, 0, true);
    y += 8;
  }
  if (inside) {
    parts.push(`<g transform="translate(${PAD} ${y})">${inside}</g>`);
    y += height + 8;
  }
  lines.forEach(({ mark, text, bold = false, dot }, index) => {
    const start = y;
    const rtl = isRtl(text);
    const side = rtl ? full - PAD - 6 : PAD + 6;
    if (mark) {
      parts.push(
        `<text x="${rtl ? full - PAD : PAD}" y="${y + ROW - 6}"${rtl ? ' text-anchor="end"' : ""} font-family="${FONT}" font-size="${SIZE}" font-weight="700" fill="#1d2b22">${escapeXml(mark)}</text>`,
      );
    }
    write(text, mark || dot !== undefined ? 28 : 0, bold);
    if (dot === undefined) return;
    const isLast = lines[index + 1]?.dot === undefined;
    const middle = start + ROW / 2 + 1;
    if (!isLast) {
      parts.push(
        `<line x1="${side}" y1="${dot ? middle : start}" x2="${side}" y2="${y + ROW / 2}" stroke="#9aa79f" stroke-width="1.5"/>`,
      );
    }
    if (dot) parts.push(`<circle cx="${side}" cy="${middle}" r="5" fill="#2563eb"/>`);
  });
  return { width: full, height: y + PAD, inside: parts.join("") };
}

/** Twice the size, so that it is sharp on phones and in print, unless it is huge. */
const MAX_SIDE = 4000;

export async function toPng({ svg, width, height }: Drawing): Promise<Blob> {
  const image = new Image();
  image.src = svgUrl(svg);
  await image.decode();
  const scale = Math.min(2, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("no picture");
  return blob;
}
