"use client";

import { useId, useMemo } from "react";
import type { GraphSpec } from "@/lib/function-graph";
import {
  format,
  graphPicture,
  GRAPH_HEIGHT as HEIGHT,
  GRAPH_WIDTH as WIDTH,
  layOut,
  PAD,
} from "@/lib/graph-layout";
import { SavePicture } from "./save-picture";

// Colours that read on the cards of every theme, and dashes so lines differ without colour.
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
      <SavePicture name={spec.title ?? "Graph"} make={() => Promise.resolve(graphPicture(spec))} />
    </figure>
  );
}
