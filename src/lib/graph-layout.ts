import type { GraphSpec } from "@/lib/function-graph";
import { escapeXml, type Picture } from "@/lib/picture";

// Where everything goes in the graph of a function, for the screen and for files.

export const GRAPH_WIDTH = 400;
export const GRAPH_HEIGHT = 280;
export const PAD = { left: 44, right: 12, top: 12, bottom: 30 };
const SAMPLES = 600;

export function layOut(spec: GraphSpec) {
  const innerWidth = GRAPH_WIDTH - PAD.left - PAD.right;
  const innerHeight = GRAPH_HEIGHT - PAD.top - PAD.bottom;
  const [x0, x1] = spec.x;
  const xs = Array.from({ length: SAMPLES + 1 }, (_, i) => x0 + ((x1 - x0) * i) / SAMPLES);
  const values = spec.functions.map(({ evaluate }) =>
    xs.map((x) => {
      const y = evaluate(x);
      return Number.isFinite(y) ? y : NaN;
    }),
  );

  const yRange = spec.y ?? autoRange(values.flat());
  const [y0, y1] = yRange;
  const sx = (x: number) => PAD.left + ((x - x0) / (x1 - x0)) * innerWidth;
  const sy = (y: number) => PAD.top + ((y1 - y) / (y1 - y0)) * innerHeight;
  const span = y1 - y0;

  const paths = values.map((ys) => {
    let d = "";
    let drawing = false;
    ys.forEach((y, i) => {
      const previous = ys[i - 1];
      // Break the line where the function is undefined, or jumps across the view (asymptotes).
      const jump = i > 0 && Math.abs(y - previous) > span * 2;
      if (Number.isNaN(y) || jump) drawing = false;
      if (Number.isNaN(y)) return;
      // Keep far-off points near the view, so the clip edge stays smooth.
      const clamped = Math.max(y0 - span, Math.min(y1 + span, y));
      d += `${drawing ? "L" : "M"}${sx(xs[i]).toFixed(1)} ${sy(clamped).toFixed(1)}`;
      drawing = true;
    });
    return d;
  });

  return {
    innerWidth,
    innerHeight,
    sx,
    sy,
    yRange,
    xTicks: ticks(x0, x1),
    yTicks: ticks(y0, y1),
    paths,
  };
}

/** A y range that shows the shape without letting asymptotes flatten everything. */
function autoRange(ys: number[]): [number, number] {
  const finite = ys.filter((y) => !Number.isNaN(y)).sort((a, b) => a - b);
  if (finite.length === 0) return [-10, 10];
  let low = finite[Math.floor(finite.length * 0.02)];
  let high = finite[Math.ceil(finite.length * 0.98) - 1];
  if (high - low < 1e-9) {
    low -= 1;
    high += 1;
  }
  const pad = (high - low) * 0.1;
  low -= pad;
  high += pad;
  // Show the x axis when it is close.
  if (low > 0 && low < (high - low) * 0.5) low = 0;
  if (high < 0 && -high < (high - low) * 0.5) high = 0;
  return [low, high];
}

/** About six round-numbered ticks between low and high. */
function ticks(low: number, high: number): number[] {
  const rough = (high - low) / 6;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? 10 * magnitude;
  const result: number[] = [];
  for (let value = Math.ceil(low / step) * step; value <= high + step * 1e-9; value += step) {
    result.push(Math.abs(value) < step * 1e-9 ? 0 : Number(value.toPrecision(12)));
  }
  return result;
}

export function format(value: number) {
  if (Math.abs(value) >= 1e5 || (Math.abs(value) < 1e-3 && value !== 0))
    return value.toExponential(0);
  return String(Number(value.toPrecision(6)));
}

/** The colours and dashes of the lines on the screen, for files on white paper. */
const LINES = [
  { color: "#2563eb", dash: "" },
  { color: "#ea580c", dash: "8 4" },
  { color: "#16a34a", dash: "2 4" },
  { color: "#9333ea", dash: "10 4 2 4" },
];
const LEGEND_ROW = 22;

/** The graph and its formulas as one picture. */
export function graphPicture(spec: GraphSpec): Picture {
  const { sx, sy, xTicks, yTicks, yRange, paths, innerWidth, innerHeight } = layOut(spec);
  const bottom = GRAPH_HEIGHT - PAD.bottom;
  const right = GRAPH_WIDTH - PAD.right;
  const line = (x1: number, y1: number, x2: number, y2: number, look: string) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${look}/>`;
  const label = (x: number, y: number, anchor: string, value: string) =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Noto Sans, sans-serif" font-size="14" fill="#4b5563">${escapeXml(value)}</text>`;
  const axis = 'stroke="#1f2937" stroke-width="1.2"';
  const grid = 'stroke="#e2e5e2"';
  const dashed = (dash: string) => (dash ? ` stroke-dasharray="${dash}"` : "");
  const height = GRAPH_HEIGHT + spec.functions.length * LEGEND_ROW + 8;
  const inside = [
    ...xTicks.flatMap((tick) => [
      line(sx(tick), PAD.top, sx(tick), bottom, grid),
      label(sx(tick), bottom + 16, "middle", format(tick)),
    ]),
    ...yTicks.flatMap((tick) => [
      line(PAD.left, sy(tick), right, sy(tick), grid),
      label(PAD.left - 6, sy(tick) + 4, "end", format(tick)),
    ]),
    yRange[0] <= 0 && yRange[1] >= 0 ? line(PAD.left, sy(0), right, sy(0), axis) : "",
    spec.x[0] <= 0 && spec.x[1] >= 0 ? line(sx(0), PAD.top, sx(0), bottom, axis) : "",
    `<clipPath id="plot"><rect x="${PAD.left}" y="${PAD.top}" width="${innerWidth}" height="${innerHeight}"/></clipPath>`,
    '<g clip-path="url(#plot)">',
    ...paths.map((d, index) =>
      d
        ? `<path d="${d}" fill="none" stroke="${LINES[index].color}" stroke-width="2.2" stroke-linejoin="round"${dashed(LINES[index].dash)}/>`
        : "",
    ),
    "</g>",
    ...spec.functions.flatMap(({ label: formula }, index) => {
      const y = GRAPH_HEIGHT + index * LEGEND_ROW + 10;
      const look = `stroke="${LINES[index].color}" stroke-width="2.2"${dashed(LINES[index].dash)}`;
      return [
        line(PAD.left, y, PAD.left + 28, y, look),
        label(PAD.left + 38, y + 5, "start", `y = ${formula}`),
      ];
    }),
  ];
  return { width: GRAPH_WIDTH, height, title: spec.title, inside: inside.join("") };
}
