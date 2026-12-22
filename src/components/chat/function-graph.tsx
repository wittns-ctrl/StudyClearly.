"use client";

import { useId, useMemo } from "react";
import type { GraphSpec } from "@/lib/function-graph";

const WIDTH = 400;
const HEIGHT = 280;
const PAD = { left: 44, right: 12, top: 12, bottom: 30 };
const SAMPLES = 600;

// Colours that read on light and dark backgrounds, and dashes so lines differ without colour.
const LINES = [
  { className: "stroke-blue-600 dark:stroke-blue-400", dash: undefined },
  { className: "stroke-orange-600 dark:stroke-orange-400", dash: "8 4" },
  { className: "stroke-green-600 dark:stroke-green-400", dash: "2 4" },
  { className: "stroke-purple-600 dark:stroke-purple-400", dash: "10 4 2 4" },
];

/** Draws the graph of one to four functions of x. */
export function FunctionGraph({ spec }: { spec: GraphSpec }) {
  const plot = useMemo(() => layOut(spec), [spec]);
  const clipId = `graph-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const label = `Graph of ${spec.functions.map(({ label }) => `y = ${label}`).join(", ")}, for x from ${spec.x[0]} to ${spec.x[1]}`;

  return (
    <figure className="flex flex-col gap-2 rounded-lg border p-3">
      {spec.title && <figcaption className="text-sm font-medium">{spec.title}</figcaption>}
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={label}
        className="h-auto w-full max-w-xl text-muted-foreground"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={PAD.left} y={PAD.top} width={plot.innerWidth} height={plot.innerHeight} />
          </clipPath>
        </defs>
        {plot.xTicks.map((tick) => (
          <g key={`x${tick}`}>
            <line
              x1={plot.sx(tick)}
              x2={plot.sx(tick)}
              y1={PAD.top}
              y2={HEIGHT - PAD.bottom}
              className="stroke-border"
            />
            <text
              x={plot.sx(tick)}
              y={HEIGHT - PAD.bottom + 16}
              textAnchor="middle"
              fontSize="14"
              fill="currentColor"
            >
              {format(tick)}
            </text>
          </g>
        ))}
        {plot.yTicks.map((tick) => (
          <g key={`y${tick}`}>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={plot.sy(tick)}
              y2={plot.sy(tick)}
              className="stroke-border"
            />
            <text
              x={PAD.left - 6}
              y={plot.sy(tick) + 4}
              textAnchor="end"
              fontSize="14"
              fill="currentColor"
            >
              {format(tick)}
            </text>
          </g>
        ))}
        {/* The axes, where they are in view. */}
        {plot.yRange[0] <= 0 && plot.yRange[1] >= 0 && (
          <line
            x1={PAD.left}
            x2={WIDTH - PAD.right}
            y1={plot.sy(0)}
            y2={plot.sy(0)}
            className="stroke-foreground"
            strokeWidth="1.2"
          />
        )}
        {spec.x[0] <= 0 && spec.x[1] >= 0 && (
          <line
            x1={plot.sx(0)}
            x2={plot.sx(0)}
            y1={PAD.top}
            y2={HEIGHT - PAD.bottom}
            className="stroke-foreground"
            strokeWidth="1.2"
          />
        )}
        <g clipPath={`url(#${clipId})`}>
          {plot.paths.map((d, index) => (
            <path
              key={index}
              d={d}
              fill="none"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeDasharray={LINES[index].dash}
              className={LINES[index].className}
            />
          ))}
        </g>
      </svg>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {spec.functions.map(({ label }, index) => (
          <li key={index} className="flex items-center gap-2">
            <svg width="24" height="8" aria-hidden>
              <line
                x1="0"
                x2="24"
                y1="4"
                y2="4"
                strokeWidth="2.2"
                strokeDasharray={LINES[index].dash}
                className={LINES[index].className}
              />
            </svg>
            <span className="font-mono">y = {label}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function layOut(spec: GraphSpec) {
  const innerWidth = WIDTH - PAD.left - PAD.right;
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;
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

function format(value: number) {
  if (Math.abs(value) >= 1e5 || (Math.abs(value) < 1e-3 && value !== 0))
    return value.toExponential(0);
  return String(Number(value.toPrecision(6)));
}
