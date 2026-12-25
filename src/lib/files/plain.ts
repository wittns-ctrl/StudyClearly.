import { readMarkdown, type Block, type Inline } from "./blocks";
import type { MathNode } from "./math";

// Text for places that cannot show formulas or bold words, such as a spreadsheet.

const SMALL = {
  up: Object.fromEntries(
    [..."0123456789+−=()ni"].map((sign, i) => [sign, [..."⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ"][i]]),
  ),
  down: Object.fromEntries(
    [..."0123456789+−=()"].map((sign, i) => [sign, [..."₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎"][i]]),
  ),
};

/** "²" where such a sign exists, or else "^(2x)". */
function raised(node: MathNode, way: "up" | "down"): string {
  const text = mathText(node).replaceAll(" ", "");
  const signs = [...text].map((sign) => SMALL[way][sign]);
  if (signs.every(Boolean)) return signs.join("");
  return `${way === "up" ? "^" : "_"}${[...text].length === 1 ? text : `(${text})`}`;
}

/** Puts brackets around anything longer than a number or a name. */
function group(node: MathNode): string {
  const text = mathText(node);
  return /^[\p{L}\p{N}.,²³]+$/u.test(text) && !/\d\p{L}/u.test(text) ? text : `(${text})`;
}

const SPACED = /^[=<>≤≥≠≈≡±→⇒⇔]$/;

export function mathText(node: MathNode): string {
  switch (node.k) {
    case "sym":
      return SPACED.test(node.v) ? ` ${node.v} ` : node.v === "∣" ? "|" : node.v;
    case "text":
    case "words":
      return node.v;
    case "space":
      return node.em > 0 ? " " : "";
    case "row":
      return node.c
        .map((part, index) => {
          const text = mathText(part);
          // "a + b", but "−b" at the start or after another sign.
          const isBetween = index > 0 && node.c[index - 1].k !== "space";
          const before = node.c[index - 1];
          const afterSign = before?.k === "sym" && /[=(<>≤≥±+−→,]/.test(before.v);
          return isBetween && !afterSign && /^[+−]$/.test(text) ? ` ${text} ` : text;
        })
        .join("")
        .replace(/ {2,}/g, " ")
        .trim();
    case "frac":
      return `${group(node.a)}/${group(node.b)}`;
    case "root": {
      const sign = node.n ? `${raised(node.n, "up")}√` : "√";
      return `${sign}${group(node.a)}`;
    }
    case "attach":
      return (
        mathText(node.a) +
        (node.b ? raised(node.b, "down") : "") +
        (node.t ? raised(node.t, "up") : "")
      );
    case "accent":
      return `${mathText(node.a)}${node.v}`;
    case "fence":
      return `${node.open}${mathText(node.a)}${node.close}`;
    case "table":
      return node.rows.map((cells) => cells.map(mathText).join(node.tight ? "" : ", ")).join("; ");
    case "arrow":
      return node.t ? ` ${node.v}(${mathText(node.t)}) ` : ` ${node.v} `;
    default:
      return mathText(node.a);
  }
}

const inlineText = (parts: Inline[]): string =>
  parts
    .map((part) => (part.t === "math" ? mathText(part.m) : part.t === "break" ? "\n" : part.v))
    .join("");

function blockText(block: Block): string {
  switch (block.t) {
    case "heading":
    case "text":
      return inlineText(block.c);
    case "small":
    case "code":
      return block.v;
    case "math":
      return mathText(block.m);
    case "question":
    case "quote":
      return block.blocks.map(blockText).join("\n");
    case "list":
      return block.items
        .map((item, index) => {
          const mark = block.start === null ? "-" : `${block.start + index}.`;
          return `${mark} ${item.map(blockText).join("\n")}`;
        })
        .join("\n");
    case "table":
      return [block.head, ...block.rows].map((row) => row.map(inlineText).join(" | ")).join("\n");
    // Pictures and lines have no words.
    default:
      return "";
  }
}

/** Formulas become signs such as x², and bold words become plain. */
export const plainText = (markdown: string): string =>
  readMarkdown(markdown).map(blockText).join("\n").trim();
