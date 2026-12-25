import type { Picture } from "@/lib/picture";

/**
 * Reads the ```parts blocks the AI writes, and draws them: a cell, a plant, the layers of the
 * Earth. The AI only lists shapes; the drawing, the numbers and the list of names are ours, so
 * names are always readable, and nothing the AI wrote gets into the picture except numbers.
 */

export type Point = [number, number];
type Shape =
  | { kind: "oval" | "box" | "triangle"; at: Point; size: Point }
  | { kind: "line" | "curve" | "blob"; points: Point[] };
export type Part = { label: string | null; color: Color; shape: Shape };
export type PartsSpec = { title?: string; parts: Part[]; labels: string[] };

/** The picture is this wide and high, for the AI. */
const GRID: Point = [100, 75];
const SCALE = 4;

const MAX_PARTS = 40;
const MAX_LABELS = 14;
const MAX_LABEL_LENGTH = 60;
const MAX_POINTS = 16;

/** A light fill and a dark edge, on white. */
const COLORS = {
  green: ["#c9e7c1", "#3f7d3a"],
  darkgreen: ["#8cc084", "#2c5f2d"],
  blue: ["#cfe4f7", "#2f6ea8"],
  purple: ["#e0d2f2", "#6b4a9c"],
  red: ["#f6c9c4", "#a83a32"],
  pink: ["#f9d9e5", "#a8476f"],
  orange: ["#fbd9b0", "#b0661c"],
  yellow: ["#fbeeb0", "#927511"],
  brown: ["#dcc3a5", "#73502c"],
  grey: ["#e3e5e3", "#5f6662"],
  white: ["#ffffff", "#5f6662"],
} as const;
export type Color = keyof typeof COLORS;

/** Null if it cannot be used. Single parts that make no sense are left out. */
export function parseParts(text: string): PartsSpec | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const { title, parts: list } = raw as Record<string, unknown>;
  if (!Array.isArray(list) || list.length > MAX_PARTS) return null;
  const parts = inOrder(list.map(readPart).filter((part) => part !== null));
  const labels = [...new Set(parts.map(({ label }) => label).filter((label) => label !== null))];
  if (labels.length < 2 || labels.length > MAX_LABELS) return null;
  return {
    ...(typeof title === "string" && title.trim() && { title: title.trim().slice(0, 120) }),
    parts,
    labels,
  };
}

function readPart(value: unknown): Part | null {
  if (!value || typeof value !== "object") return null;
  const { label, shape, at, size, points, color } = value as Record<string, unknown>;
  const name = typeof label === "string" ? label.trim() : "";
  if (name.length > MAX_LABEL_LENGTH) return null;
  const read = readShape(shape, at, size, points);
  if (!read) return null;
  return {
    label: name || null,
    color: typeof color === "string" && Object.hasOwn(COLORS, color) ? (color as Color) : "grey",
    shape: read,
  };
}

function readShape(kind: unknown, at: unknown, size: unknown, points: unknown): Shape | null {
  if (kind === "oval" || kind === "box" || kind === "triangle") {
    const middle = readPoint(at);
    const extent = readPoint(size);
    if (!middle || !extent || extent[0] < 1 || extent[1] < 1) return null;
    return { kind, at: middle, size: extent };
  }
  if (kind === "line" || kind === "curve" || kind === "blob") {
    if (!Array.isArray(points) || points.length > MAX_POINTS) return null;
    const all = points.map(readPoint);
    if (all.length < (kind === "blob" ? 3 : 2) || all.some((point) => point === null)) return null;
    return { kind, points: all as Point[] };
  }
  return null;
}

/** Kept inside the picture. */
function readPoint(value: unknown): Point | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [x, y] = value;
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x + y)) return null;
  return [Math.min(Math.max(x, 0), GRID[0]), Math.min(Math.max(y, 0), GRID[1])];
}

// Drawing. Curves go smoothly through their points (Catmull-Rom).

const STEPS = 8;

function smooth(points: Point[], closed: boolean): Point[] {
  const count = points.length;
  const at = (index: number) =>
    closed ? points[(index + count) % count] : points[Math.min(Math.max(index, 0), count - 1)];
  const result: Point[] = [];
  for (let index = 0; index < (closed ? count : count - 1); index += 1) {
    const [a, b, c, d] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    for (let step = 0; step < STEPS; step += 1) {
      const t = step / STEPS;
      const along = (axis: 0 | 1) =>
        0.5 *
        (2 * b[axis] +
          (c[axis] - a[axis]) * t +
          (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t +
          (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t * t * t);
      result.push([along(0), along(1)]);
    }
  }
  if (!closed) result.push(points[count - 1]);
  return result;
}

/** Asked for at every place in the picture, so each is worked out once. */
const outlines = new WeakMap<Shape, Point[]>();

function outline(shape: Shape): Point[] {
  const known = outlines.get(shape);
  if (known) return known;
  const points = trace(shape);
  outlines.set(shape, points);
  return points;
}

function trace(shape: Shape): Point[] {
  if ("points" in shape) {
    return shape.kind === "line" ? shape.points : smooth(shape.points, shape.kind === "blob");
  }
  const [x, y] = shape.at;
  const [halfWidth, halfHeight] = [shape.size[0] / 2, shape.size[1] / 2];
  return [
    [x, y - halfHeight],
    [x + halfWidth, y + halfHeight],
    [x - halfWidth, y + halfHeight],
  ];
}

function covers(shape: Shape, [x, y]: Point): boolean {
  if (shape.kind === "oval" || shape.kind === "box") {
    const dx = (x - shape.at[0]) / (shape.size[0] / 2);
    const dy = (y - shape.at[1]) / (shape.size[1] / 2);
    return shape.kind === "oval" ? dx * dx + dy * dy <= 1 : Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
  }
  if (shape.kind === "line" || shape.kind === "curve") return false;
  const points = outline(shape);
  let inside = false;
  // Without lists for each edge, because this runs millions of times for a full picture.
  let before = points[points.length - 1];
  for (const point of points) {
    const y1 = point[1];
    const y2 = before[1];
    if (y1 > y !== y2 > y && x < ((before[0] - point[0]) * (y - y1)) / (y2 - y1) + point[0]) {
      inside = !inside;
    }
    before = point;
  }
  return inside;
}

/** Some places on the shape, to see what it lies under. */
function places(shape: Shape): Point[] {
  if ("points" in shape || shape.kind === "triangle") return outline(shape);
  const [halfWidth, halfHeight] = [shape.size[0] / 2, shape.size[1] / 2];
  return Array.from({ length: 16 }, (_, turn): Point => {
    const [x, y] = [Math.cos((turn * Math.PI) / 8), Math.sin((turn * Math.PI) / 8)];
    // The corners of a box, and not only its sides.
    const reach = shape.kind === "box" ? 1 / Math.max(Math.abs(x), Math.abs(y)) : 1;
    return [shape.at[0] + x * reach * halfWidth, shape.at[1] + y * reach * halfHeight];
  });
}

/** The AI sometimes lists a big part last. It goes behind everything it would hide. */
function inOrder(parts: Part[]): Part[] {
  const result: Part[] = [];
  for (const part of parts) {
    const hidden = result.findIndex(({ shape }) =>
      places(shape).every((place) => covers(part.shape, place)),
    );
    result.splice(hidden === -1 ? result.length : hidden, 0, part);
  }
  return result;
}

// Math.hypot is many times slower, and this runs for every place in the picture.
const distance = (a: Point, b: Point) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
const RADIUS = 3.1;
const GAP = RADIUS * 2 + 0.6;
/** Room for a number inside a part. */
const NEEDED = RADIUS + 0.8;

type Marker = {
  number: number;
  at: Point;
  /** A place on the part, when the number stands beside it. */
  from?: Point;
};

/** Puts a number on each named part: inside it where there is room, or else beside it. */
function placeMarkers({ parts, labels }: PartsSpec): Marker[] {
  const cells: Point[] = [];
  for (let y = 1; y < GRID[1]; y += 2) for (let x = 1; x < GRID[0]; x += 2) cells.push([x, y]);
  // Which part is on top at each place.
  const top = cells.map((cell) => parts.findLastIndex(({ shape }) => covers(shape, cell)));
  const markers: Marker[] = [];
  const room = (at: Point) => Math.min(...markers.map((other) => distance(other.at, at)), 99);

  labels.forEach((label, index) => {
    const number = index + 1;
    const own = parts.flatMap((part, place) => (part.label === label ? [place] : []));
    const others = cells.filter((_, cell) => !own.includes(top[cell]));
    let best: { at: Point; score: number } | null = null;
    cells.forEach((cell, place) => {
      if (!own.includes(top[place])) return;
      const [x, y] = cell;
      let clear = Math.min(x, y, GRID[0] - x, GRID[1] - y);
      if (clear < NEEDED || room(cell) < GAP) return;
      for (const other of others) {
        clear = Math.min(clear, distance(other, cell));
        if (clear < NEEDED) return;
      }
      const score = Math.min(clear, 8) + Math.min(room(cell), 16) / 4;
      if (!best || score > best.score) best = { at: cell, score };
    });
    if (best) {
      markers.push({ number, at: (best as { at: Point }).at });
      return;
    }
    // Too small or too thin for a number, so it stands beside it with a line to it.
    const from = anchor(parts, own, cells, top);
    let beside: { at: Point; score: number } | null = null;
    for (let radius = 7; radius <= 22; radius += 2.5) {
      for (let turn = 0; turn < 16; turn += 1) {
        const angle = (turn * Math.PI) / 8;
        const at: Point = [from[0] + radius * Math.cos(angle), from[1] + radius * Math.sin(angle)];
        const isInside =
          at[0] > RADIUS + 0.5 &&
          at[1] > RADIUS + 0.5 &&
          at[0] < GRID[0] - RADIUS - 0.5 &&
          at[1] < GRID[1] - RADIUS - 0.5;
        if (!isInside || room(at) < GAP) continue;
        // Free space is best, and then a big part rather than a small one it would hide.
        const under = parts.findLast(({ shape }) => covers(shape, at));
        const hides = under ? (area(under.shape) > 400 ? 3 : 9) : 0;
        const score = -radius / 2 - hides;
        if (!beside || score > beside.score) beside = { at, score };
      }
    }
    markers.push({ number, at: (beside as { at: Point } | null)?.at ?? from, from });
  });
  return markers;
}

const area = (shape: Shape) => ("size" in shape ? shape.size[0] * shape.size[1] : 200);

/** A place on the part that can be seen. */
function anchor(parts: Part[], own: number[], cells: Point[], top: number[]): Point {
  const { shape } = parts[own[0]];
  if (shape.kind === "line" || shape.kind === "curve") {
    const points = outline(shape).flatMap((point, index, all): Point[] => {
      const next = all[index + 1];
      return next ? [point, [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2]] : [point];
    });
    const later = parts.slice(own[0] + 1);
    const open = points.filter((point) => !later.some((other) => covers(other.shape, point)));
    const visible = open.length > 0 ? open : points;
    return visible[Math.floor(visible.length / 2)];
  }
  const seen = cells.filter((_, cell) => own.includes(top[cell]));
  const center: Point =
    "at" in shape
      ? shape.at
      : [
          shape.points.reduce((sum, [x]) => sum + x, 0) / shape.points.length,
          shape.points.reduce((sum, [, y]) => sum + y, 0) / shape.points.length,
        ];
  if (seen.length === 0) return center;
  return seen.reduce((best, cell) =>
    distance(cell, center) < distance(best, center) ? cell : best,
  );
}

const n = (value: number) => String(Math.round(value * SCALE * 10) / 10);

function drawShape({ shape, color }: Part): string {
  const [fill, edge] = COLORS[color];
  if (shape.kind === "oval") {
    return `<ellipse cx="${n(shape.at[0])}" cy="${n(shape.at[1])}" rx="${n(shape.size[0] / 2)}" ry="${n(shape.size[1] / 2)}" fill="${fill}" stroke="${edge}" stroke-width="2"/>`;
  }
  if (shape.kind === "box") {
    const [width, height] = shape.size;
    const corner = Math.min(width, height, 12) / 5;
    return `<rect x="${n(shape.at[0] - width / 2)}" y="${n(shape.at[1] - height / 2)}" width="${n(width)}" height="${n(height)}" rx="${n(corner)}" fill="${fill}" stroke="${edge}" stroke-width="2"/>`;
  }
  const points = outline(shape)
    .map(([x, y]) => `${n(x)},${n(y)}`)
    .join(" ");
  if (shape.kind === "line" || shape.kind === "curve") {
    // White is for shapes with an edge; a white line could not be seen.
    return `<polyline points="${points}" fill="none" stroke="${edge}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return `<polygon points="${points}" fill="${fill}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>`;
}

function drawParts(spec: PartsSpec): string {
  const markers = placeMarkers(spec);
  const ink = "#1d2b22";
  return [
    ...spec.parts.map(drawShape),
    ...markers.flatMap(({ at, from }) =>
      from
        ? [
            `<line x1="${n(from[0])}" y1="${n(from[1])}" x2="${n(at[0])}" y2="${n(at[1])}" stroke="${ink}" stroke-width="1.5"/><circle cx="${n(from[0])}" cy="${n(from[1])}" r="3" fill="${ink}"/>`,
          ]
        : [],
    ),
    ...markers.map(
      ({ number, at }) =>
        `<circle cx="${n(at[0])}" cy="${n(at[1])}" r="${n(RADIUS)}" fill="#ffffff" stroke="${ink}" stroke-width="1.5"/><text x="${n(at[0])}" y="${n(at[1] + 1.15)}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="13" font-weight="700" fill="${ink}">${number}</text>`,
    ),
  ].join("");
}

/** The drawing alone. Its names go in a list below it. */
export const partsPicture = (spec: PartsSpec): Picture => ({
  width: GRID[0] * SCALE,
  height: GRID[1] * SCALE,
  title: spec.title,
  inside: drawParts(spec),
});
