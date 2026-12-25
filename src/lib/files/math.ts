import katex from "katex";

/**
 * Reads formulas for files. KaTeX, which also draws them on the site, turns the TeX into MathML,
 * and this turns the MathML into a small tree that the PDF and Word writers both draw. So a
 * formula that works on the site works in a file, and nothing in it is ever run as code.
 */
export type MathNode =
  /** A letter or sign; a number or a name such as "sin"; or plain words. `style` is a mathvariant. */
  | { k: "sym" | "text" | "words"; v: string; style?: string }
  | { k: "row"; c: MathNode[] }
  | { k: "frac"; a: MathNode; b: MathNode; bar: boolean }
  | { k: "root"; a: MathNode; n?: MathNode }
  /** Text above and below; `limits` puts it straight over and under, as with a sum. */
  | { k: "attach"; a: MathNode; t?: MathNode; b?: MathNode; limits: boolean }
  | { k: "accent"; a: MathNode; v: string }
  /** A line or brace over or under. */
  | { k: "over" | "under"; a: MathNode; v: "line" | "brace" }
  | { k: "fence"; open: string; close: string; a: MathNode }
  | { k: "table"; rows: MathNode[][]; align: ("left" | "center" | "right")[]; tight: boolean }
  | { k: "arrow"; v: string; t?: MathNode; b?: MathNode }
  | { k: "cancel" | "box"; a: MathNode }
  /** Drawn large, or small as in a line of text. */
  | { k: "style"; a: MathNode; large: boolean }
  | { k: "space"; em: number };

/** Deeper formulas are not real ones, and the PDF maker has a limit, too. */
const MAX_DEPTH = 24;

const depthOf = (value: unknown): number =>
  typeof value === "object" && value !== null
    ? 1 + Math.max(0, ...Object.values(value).map(depthOf))
    : 0;

/** Null when KaTeX cannot read it. */
export function readMath(tex: string, display: boolean): MathNode | null {
  let xml: string;
  try {
    xml = katex.renderToString(tex, {
      output: "mathml",
      displayMode: display,
      throwOnError: true,
      strict: false,
    });
  } catch {
    return null;
  }
  const root = parseXml(xml);
  const math = root && convert(root);
  return math && depthOf(math) <= MAX_DEPTH ? math : null;
}

type Tag = { name: string; attributes: Record<string, string>; children: Tag[]; text: string };

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const decode = (text: string) =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, decimal, name) =>
    hex || decimal
      ? String.fromCodePoint(parseInt(hex ?? decimal, hex ? 16 : 10))
      : (ENTITIES[name] ?? all),
  );

/** KaTeX's output is always well formed, so this reads only what it writes. */
function parseXml(xml: string): Tag | null {
  const root: Tag = { name: "", attributes: {}, children: [], text: "" };
  const open = [root];
  for (const [, closing, name, rest, empty, text] of xml.matchAll(
    /<(\/?)([\w:]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g,
  )) {
    const parent = open[open.length - 1];
    if (text !== undefined) parent.text += decode(text);
    else if (closing) open.pop();
    else {
      const tag: Tag = { name, attributes: {}, children: [], text: "" };
      for (const [, key, value] of rest.matchAll(/([\w:-]+)="([^"]*)"/g)) {
        tag.attributes[key] = decode(value);
      }
      parent.children.push(tag);
      if (!empty) open.push(tag);
    }
  }
  return find(root, "semantics")?.children[0] ?? null;
}

function find(tag: Tag, name: string): Tag | null {
  if (tag.name === name) return tag;
  for (const child of tag.children) {
    const found = find(child, name);
    if (found) return found;
  }
  return null;
}

const row = (nodes: MathNode[]): MathNode =>
  nodes.length === 1 ? nodes[0] : { k: "row", c: nodes };

/** The sign alone, if the tag is just one, such as the arrow of an accent. */
function sign(tag: Tag): string | null {
  if (tag.name === "mo") return tag.text;
  return tag.children.length === 1 ? sign(tag.children[0]) : null;
}

/** The combining character for each accent KaTeX draws. */
const ACCENTS: Record<string, string> = {
  "⃗": "\u20d7",
  "^": "\u0302",
  "~": "\u0303",
  "˜": "\u0303",
  ˉ: "\u0304",
  "˙": "\u0307",
  "¨": "\u0308",
  ˇ: "\u030c",
  "˘": "\u0306",
  ˊ: "\u0301",
  "´": "\u0301",
  ˋ: "\u0300",
  "`": "\u0300",
  "˚": "\u030a",
};
const LINES = ["‾", "¯", "_", "\u0332", "\u203e"];
const BRACES = ["⏞", "⏟"];
const ARROW = /^[←-⇿⟵-⟿⥀-⥿]$/;
const FUNCTION_APPLICATION = "\u2061";

function convert(tag: Tag): MathNode {
  const { name, attributes, children, text } = tag;
  const child = (index: number) => convert(children[index] ?? EMPTY);
  switch (name) {
    case "mi": {
      const style = attributes.mathvariant;
      // Words such as "sin" stand upright; single letters slant.
      return [...text].length > 1 && !style
        ? { k: "text", v: text }
        : { k: "sym", v: text, ...(style && { style }) };
    }
    case "mn":
    case "mtext":
    case "ms": {
      const style = attributes.mathvariant;
      return {
        k: name === "mn" ? "text" : "words",
        v: text.replaceAll("\u00a0", " "),
        ...(style && { style }),
      };
    }
    case "mo":
      if (text === FUNCTION_APPLICATION || text === "\u2062" || text === "\u2063") return row([]);
      return [...text].length > 1 ? { k: "text", v: text } : { k: "sym", v: text };
    case "mspace":
      return { k: "space", em: parseFloat(attributes.width ?? "0") || 0 };
    case "mfrac":
      return {
        k: "frac",
        a: child(0),
        b: child(1),
        bar: !/^0(?!\.\d*[1-9])/.test(attributes.linethickness ?? ""),
      };
    case "msqrt":
      return { k: "root", a: convertRow(children) };
    case "mroot":
      return { k: "root", a: child(0), n: child(1) };
    case "msub":
      return { k: "attach", a: child(0), b: child(1), limits: false };
    case "msup":
      return { k: "attach", a: child(0), t: child(1), limits: false };
    case "msubsup":
      return { k: "attach", a: child(0), b: child(1), t: child(2), limits: false };
    case "munder":
    case "mover":
    case "munderover":
      return overOrUnder(tag);
    case "mtable":
      return table(tag);
    case "menclose":
      return {
        k: /strike/.test(attributes.notation ?? "") ? "cancel" : "box",
        a: convertRow(children),
      };
    case "mphantom":
      return row([]);
    case "mstyle": {
      const inside = convertRow(children);
      const large = attributes.displaystyle;
      return large ? { k: "style", a: inside, large: large === "true" } : inside;
    }
    default:
      return convertRow(children);
  }
}

const EMPTY: Tag = { name: "mrow", attributes: {}, children: [], text: "" };

/** A row, with everything between two stretching brackets put in one pair of brackets. */
function convertRow(children: Tag[]): MathNode {
  const nodes: MathNode[] = [];
  const isFence = (tag: Tag) => tag.name === "mo" && tag.attributes.fence === "true";
  for (let index = 0; index < children.length; index += 1) {
    if (!isFence(children[index])) {
      nodes.push(convert(children[index]));
      continue;
    }
    const end = children.findIndex((tag, other) => other > index && isFence(tag));
    const last = end === -1 ? children.length : end;
    nodes.push({
      k: "fence",
      open: children[index].text.trim(),
      close: end === -1 ? "" : children[end].text.trim(),
      a: convertRow(children.slice(index + 1, last)),
    });
    index = last;
  }
  // KaTeX adds empty parts for spacing, which would get in the way.
  return row(nodes.filter((node) => node.k !== "row" || node.c.length > 0));
}

function overOrUnder({ name, children }: Tag): MathNode {
  const [base, second, third] = children;
  const under = name === "mover" ? undefined : second;
  const over = name === "mover" ? second : third;
  const arrow = sign(base);
  if (arrow && ARROW.test(arrow)) {
    return {
      k: "arrow",
      v: arrow,
      ...(over && { t: convert(over) }),
      ...(under && { b: convert(under) }),
    };
  }
  if (name !== "munderover") {
    const mark = sign(second) ?? "";
    const side = name === "mover" ? "over" : "under";
    if (LINES.includes(mark)) return { k: side, a: convert(base), v: "line" };
    if (BRACES.includes(mark)) return { k: side, a: convert(base), v: "brace" };
    if (side === "over" && ACCENTS[mark]) {
      return { k: "accent", a: convert(base), v: ACCENTS[mark] };
    }
    if (side === "over" && ARROW.test(mark)) {
      return { k: "accent", a: convert(base), v: mark === "←" ? "\u20d6" : "\u20d7" };
    }
  }
  return {
    k: "attach",
    a: convert(base),
    ...(over && { t: convert(over) }),
    ...(under && { b: convert(under) }),
    limits: true,
  };
}

function table({ attributes, children }: Tag): MathNode {
  const rows = children.map((tableRow) =>
    tableRow.children.map((cell) => convertRow(cell.children)),
  );
  const columns = Math.max(0, ...rows.map(({ length }) => length));
  const align = (attributes.columnalign ?? "").split(" ");
  return {
    k: "table",
    rows: rows.map((cells) => [...cells, ...Array(columns - cells.length).fill(row([]))]),
    align: Array.from({ length: columns }, (_, index) => {
      const side = align[index] ?? align[align.length - 1];
      return side === "left" || side === "right" ? side : "center";
    }),
    tight: (attributes.columnspacing ?? "").startsWith("0em"),
  };
}
