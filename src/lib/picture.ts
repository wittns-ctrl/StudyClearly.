// Pictures as SVG, made by our own code or by Mermaid. Shared by the browser and the server.

/** A drawing of ours: its shapes, and the title that belongs above it. */
export type Picture = { width: number; height: number; title?: string; inside: string };
/** A finished SVG file. */
export type Drawing = { svg: string; width: number; height: number };

export const escapeXml = (text: string) =>
  text
    // Not allowed in XML at all.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(
      /[&<>"]/g,
      (sign) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[sign]!,
    );

export const toDrawing = ({ width, height, inside }: Omit<Picture, "title">): Drawing => ({
  width,
  height,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#ffffff"/>${inside}</svg>`,
});

/** For an <img>, where an SVG cannot run anything. */
export const svgUrl = (svg: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
