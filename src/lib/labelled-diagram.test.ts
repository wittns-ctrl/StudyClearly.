import { describe, expect, it } from "vitest";
import { parseParts, partsPicture } from "./labelled-diagram";
import { toDrawing } from "./picture";

const oval = (label: string, size: number, more = {}) => ({
  label,
  shape: "oval",
  at: [50, 38],
  size: [size, size],
  color: "blue",
  ...more,
});
const read = (...parts: unknown[]) => parseParts(JSON.stringify({ title: "Test", parts }));

describe("parseParts", () => {
  it("reads parts, and counts the same name once", () => {
    const spec = read(oval("Cell", 70), oval("Nucleus", 20), oval("Nucleus", 10), oval("", 5));
    expect(spec?.labels).toEqual(["Cell", "Nucleus"]);
    expect(spec?.parts).toHaveLength(4);
  });

  it("puts a big part behind the ones it would hide", () => {
    const spec = read(oval("Core", 20), oval("Mantle", 50), oval("Crust", 70));
    expect(spec?.labels).toEqual(["Crust", "Mantle", "Core"]);
  });

  it("leaves out parts that make no sense, and keeps the rest", () => {
    const spec = read(
      oval("Good", 60),
      oval("Also good", 20, { color: "constructor" }),
      oval("No size", 0),
      oval("x".repeat(61), 30),
      { label: "One point", shape: "line", points: [[1, 1]] },
      { label: "Star", shape: "star", at: [1, 1], size: [5, 5] },
      { label: "Words", shape: "oval", at: ["1", 2], size: [5, 5] },
      null,
    );
    expect(spec?.labels).toEqual(["Good", "Also good"]);
    expect(spec?.parts[1].color).toBe("grey");
  });

  it("refuses what cannot be a labelled diagram", () => {
    expect(parseParts("{broken")).toBeNull();
    expect(parseParts("null")).toBeNull();
    expect(parseParts('{"parts": "x"}')).toBeNull();
    expect(read(oval("Only one", 50))).toBeNull();
    expect(read(...Array.from({ length: 41 }, (_, i) => oval(`P${i % 3}`, 50)))).toBeNull();
    expect(read(...Array.from({ length: 15 }, (_, i) => oval(`P${i}`, 50)))).toBeNull();
  });
});

describe("partsPicture", () => {
  const numbers = (inside: string) =>
    [...inside.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>(\d+)</g)].map(([, x, y, n]) => ({
      x: Number(x),
      y: Number(y),
      n: Number(n),
    }));

  it("numbers each name once, apart from each other and inside the picture", () => {
    const thin = Array.from({ length: 8 }, (_, i) => ({
      label: `Thread ${i}`,
      shape: "line",
      points: [
        [10 + i, 5],
        [60 + i, 70],
      ],
    }));
    const { inside, width, height } = partsPicture(
      read(oval("Cell", 70), oval("Tiny", 2), ...thin)!,
    );
    const found = numbers(inside);
    expect(found.map(({ n }) => n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    found.forEach((one, index) => {
      expect(one.x > 8 && one.x < width - 8 && one.y > 8 && one.y < height).toBe(true);
      for (const other of found.slice(index + 1)) {
        expect(Math.hypot(one.x - other.x, one.y - other.y)).toBeGreaterThan(20);
      }
    });
  });

  it("never puts the AI's words into the picture", () => {
    const spec = read(oval("<script>alert(1)</script>", 60), oval('" onload="x', 20))!;
    const { svg } = toDrawing(partsPicture(spec));
    expect(svg).not.toMatch(/script|onload|alert/);
  });
});
