import type { MathNode } from "./math";

// Writes formulas in Word's own format (OMML), so learners can edit them in Word.

const escape = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (sign) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[sign]!,
  );
const attribute = (name: string, value: string) => `<m:${name} m:val="${escape(value)}"/>`;
const wrap = (name: string, inside: string) => `<m:${name}>${inside}</m:${name}>`;

/** Word's names for the letter styles of MathML. */
const SCRIPTS: Record<string, string> = {
  "double-struck": "double-struck",
  script: "script",
  fraktur: "fraktur",
  "sans-serif": "sans-serif",
  monospace: "monospace",
};

function run(text: string, upright: boolean, style = ""): string {
  if (!text) return "";
  const script = SCRIPTS[style];
  const look = style.startsWith("bold")
    ? style === "bold-italic"
      ? "bi"
      : "b"
    : upright || script || style === "normal"
      ? "p"
      : "i";
  return wrap(
    "r",
    wrap("rPr", (script ? attribute("scr", script) : "") + attribute("sty", look)) +
      '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>' +
      `<m:t xml:space="preserve">${escape(text)}</m:t>`,
  );
}

/** Words inside a formula, set as normal text. */
const words = (text: string) =>
  wrap(
    "r",
    wrap("rPr", "<m:nor/>") +
      '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>' +
      `<m:t xml:space="preserve">${escape(text)}</m:t>`,
  );

/** Sums, products and integrals, which Word draws large. */
const LARGE = /^[∑∏∐∫∬∭∮⋃⋂⨁⨂⋁⋀]$/;
/** A large sign takes what follows, up to one of these. */
const ENDS = /^[=<>≤≥≠≈≡+−±→⇒⇔,;]$/;

export const toWordMath = (node: MathNode, display: boolean): string =>
  display ? wrap("oMathPara", wrap("oMath", write(node))) : wrap("oMath", write(node));

function write(node: MathNode | undefined): string {
  if (!node) return "";
  const inside = "a" in node ? write(node.a) : "";
  switch (node.k) {
    case "sym":
      return run(node.v, false, node.style);
    case "text":
      return run(node.v, true, node.style);
    case "words":
      return words(node.v);
    case "space":
      return node.em > 0 ? words(node.em >= 1 ? "\u2003" : "\u2009") : "";
    case "style":
      return inside;
    case "row":
      return writeRow(node.c);
    case "frac":
      return wrap(
        "f",
        (node.bar ? "" : wrap("fPr", attribute("type", "noBar"))) +
          wrap("num", inside) +
          wrap("den", write(node.b)),
      );
    case "root":
      return wrap(
        "rad",
        (node.n ? "" : wrap("radPr", attribute("degHide", "1"))) +
          wrap("deg", write(node.n)) +
          wrap("e", inside),
      );
    case "attach":
      return attach(node, inside);
    case "accent":
      return wrap("acc", wrap("accPr", attribute("chr", node.v)) + wrap("e", inside));
    case "over":
    case "under": {
      const top = node.k === "over";
      if (node.v === "line") {
        return wrap(
          "bar",
          wrap("barPr", attribute("pos", top ? "top" : "bot")) + wrap("e", inside),
        );
      }
      return wrap(
        "groupChr",
        wrap(
          "groupChrPr",
          attribute("chr", top ? "⏞" : "⏟") +
            attribute("pos", top ? "top" : "bot") +
            attribute("vertJc", top ? "bot" : "top"),
        ) + wrap("e", inside),
      );
    }
    case "fence":
      return wrap(
        "d",
        wrap("dPr", attribute("begChr", node.open) + attribute("endChr", node.close)) +
          wrap("e", inside),
      );
    case "table":
      return table(node);
    case "arrow": {
      const long = run({ "→": "⟶", "←": "⟵" }[node.v] ?? node.v, true);
      const lower = node.b ? limit("limLow", long, write(node.b)) : long;
      return node.t ? limit("limUpp", lower, write(node.t)) : lower;
    }
    case "cancel":
    case "box":
      return wrap(
        "borderBox",
        (node.k === "box"
          ? ""
          : wrap(
              "borderBoxPr",
              ["hideTop", "hideBot", "hideLeft", "hideRight", "strikeBLTR"]
                .map((name) => attribute(name, "1"))
                .join(""),
            )) + wrap("e", inside),
      );
  }
}

const limit = (name: "limLow" | "limUpp", base: string, text: string) =>
  wrap(name, wrap("e", base) + wrap("lim", text));

/** The large sign that a node is, with what stands above and below it. */
function largeSign(node: MathNode) {
  const { a, t, b, limits } =
    node.k === "attach" ? node : { a: node, t: undefined, b: undefined, limits: true };
  return a.k === "sym" && LARGE.test(a.v) ? { sign: a.v, t, b, limits } : null;
}

const isName = (node: MathNode) => node.k === "text" && /^\p{L}+$/u.test(node.v);

function writeRow(nodes: MathNode[]): string {
  let xml = "";
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    const next = nodes[index + 1];
    // Such as "lim", which belongs to what follows it.
    if (node.k === "attach" && node.b && !node.t && isName(node.a) && next) {
      const name = limit("limLow", write(node.a), write(node.b));
      xml += wrap("func", wrap("fName", name) + wrap("e", write(next)));
      index += 1;
      continue;
    }
    const large = largeSign(node);
    if (!large) {
      xml += write(node);
      continue;
    }
    // Word shows an empty box if a sum has nothing to add up, so it gets what follows it.
    const rest = nodes.slice(index + 1);
    const end = rest.findIndex((next) => next.k === "sym" && ENDS.test(next.v));
    const body = end === -1 ? rest : rest.slice(0, end);
    xml += nary(large, writeRow(body));
    index += body.length;
  }
  return xml;
}

function nary(
  { sign, t, b, limits }: NonNullable<ReturnType<typeof largeSign>>,
  body: string,
): string {
  return wrap(
    "nary",
    wrap(
      "naryPr",
      attribute("chr", sign) +
        attribute("limLoc", limits ? "undOvr" : "subSup") +
        (b ? "" : attribute("subHide", "1")) +
        (t ? "" : attribute("supHide", "1")),
    ) +
      wrap("sub", write(b)) +
      wrap("sup", write(t)) +
      wrap("e", body || run("\u200b", true)),
  );
}

function attach(node: Extract<MathNode, { k: "attach" }>, base: string): string {
  const large = largeSign(node);
  if (large) return nary(large, "");
  const { t, b } = node;
  if (node.limits) {
    const lower = b ? limit("limLow", base, write(b)) : base;
    return t ? limit("limUpp", lower, write(t)) : lower;
  }
  const inside = wrap("e", base || run("\u200b", true));
  if (t && b) return wrap("sSubSup", inside + wrap("sub", write(b)) + wrap("sup", write(t)));
  if (t) return wrap("sSup", inside + wrap("sup", write(t)));
  return b ? wrap("sSub", inside + wrap("sub", write(b))) : base;
}

function table({ rows, align, tight }: Extract<MathNode, { k: "table" }>): string {
  const columns = align
    .map((side) => wrap("mc", wrap("mcPr", attribute("count", "1") + attribute("mcJc", side))))
    .join("");
  return wrap(
    "m",
    wrap(
      "mPr",
      attribute("plcHide", "1") +
        // Lines of working have no gap before the "=".
        (tight ? attribute("cGpRule", "3") + attribute("cGp", "0") : "") +
        wrap("mcs", columns),
    ) +
      rows
        .map((cells) => wrap("mr", cells.map((cell) => wrap("e", writeCell(cell))).join("")))
        .join(""),
  );
}

/** Some programs cannot show a cell that begins with "=", so something empty goes before it. */
function writeCell(cell: MathNode): string {
  const inside = cell.k === "style" ? cell.a : cell;
  const first = inside.k === "row" ? inside.c[0] : inside;
  return (first?.k === "sym" && ENDS.test(first.v) ? words("\u200b") : "") + write(cell);
}
