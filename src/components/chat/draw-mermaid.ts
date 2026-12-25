import { cleanDiagram, MAX_DIAGRAM_LENGTH } from "@/lib/diagram-text";
import type { Drawing } from "@/lib/picture";

let loading: Promise<(typeof import("mermaid"))["default"]> | null = null;

/** Loads Mermaid only when an answer has a diagram. */
function loadMermaid() {
  loading ??= import("mermaid").then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "stricter",
      theme: "neutral",
      maxTextSize: MAX_DIAGRAM_LENGTH,
    });
    return mermaid;
  });
  return loading;
}

/** Draws a diagram as an SVG on white. Throws if Mermaid cannot read it. */
export async function drawMermaid(code: string, availableWidth: number): Promise<Drawing> {
  const text = cleanDiagram(code);
  if (!text) throw new Error("not a diagram");
  const mermaid = await loadMermaid();
  const id = `diagram-${crypto.randomUUID()}`;
  const drawn = await mermaid.render(id, text, { availableWidth });
  const document = new DOMParser().parseFromString(drawn.svg, "image/svg+xml");
  const root = document.documentElement;
  if (root.nodeName !== "svg" || document.querySelector("parsererror")) throw new Error("not svg");
  const [width, height] = [Math.ceil(drawn.width), Math.ceil(drawn.height)];
  // An image needs its own size.
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  // The style holds Mermaid's colours and fonts, so only its sizing is overridden.
  root.setAttribute(
    "style",
    `${root.getAttribute("style") ?? ""};max-width:none;width:${width}px;background:#ffffff`,
  );
  return { svg: new XMLSerializer().serializeToString(root), width, height };
}
