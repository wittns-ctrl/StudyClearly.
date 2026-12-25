import { describe, expect, it } from "vitest";
import { parseGraph } from "./function-graph";
import { graphPicture } from "./graph-layout";
import { escapeXml, toDrawing } from "./picture";

describe("graphPicture", () => {
  it("draws each function in its own look, with its formula", () => {
    const spec = parseGraph('{"functions": ["x^2", "2*x + 1"], "x": [-2, 5]}')!;
    const { svg, height } = toDrawing(graphPicture(spec));
    expect(svg.match(/<path [^>]*stroke="#[0-9a-f]{6}"/g)).toHaveLength(2);
    expect(svg).toContain("y = x^2");
    expect(svg).toContain("y = 2*x + 1");
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    expect(height).toBeGreaterThan(300);
  });

  it("survives a function that is never drawn", () => {
    const spec = parseGraph('{"functions": ["sqrt(-1 - x^2)"], "x": [-2, 2]}');
    if (spec) expect(toDrawing(graphPicture(spec)).svg).not.toMatch(/NaN|undefined/);
  });
});

it("escapeXml makes any text safe inside an SVG", () => {
  expect(escapeXml('<a b="c">&\u0000\u000b')).toBe("&lt;a b=&quot;c&quot;&gt;&amp;");
});
