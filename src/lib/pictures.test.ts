import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { gemini } from "@/lib/ai/gemini";
import { readPlan } from "@/lib/ai/pictures";
import { BlockedError, ProviderError } from "@/lib/ai/provider";
import { labelPicture } from "@/lib/picture-label";

describe("the plan for a picture", () => {
  it("reads a scene and what it shows", () => {
    const plan = { kind: "picture", scene: " A river. ", about: "A river in the hills" };
    expect(readPlan(plan)).toEqual({ scene: "A river.", about: "A river in the hills" });
  });

  it("refuses what must not become a picture, whatever else it says", () => {
    for (const kind of ["drawing", "person", "unsafe"]) {
      expect(readPlan({ kind, scene: "x", about: "y" })).toHaveProperty("refusal");
    }
  });

  it("does not use a bad reply", () => {
    for (const bad of [
      null,
      "picture",
      { kind: "picture", scene: "", about: "x" },
      { kind: "picture", scene: "x" },
      { kind: "other", scene: "x", about: "y" },
      { scene: "x", about: "y" },
    ]) {
      expect(readPlan(bad)).toBeNull();
    }
  });
});

describe("making a picture with Gemini", () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (body: unknown, status = 200) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(body, { status })),
    );
  const make = () => gemini.makePicture("model", "A river", new AbortController().signal);

  it("finds the picture between text and drafts", async () => {
    const data = (mimeType: string, content: string) => ({ mimeType, data: content });
    reply({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              { text: "Here it is" },
              { thought: true, inlineData: data("image/png", "draft") },
              { inlineData: data("image/png", "final") },
            ],
          },
        },
      ],
    });
    expect(await make()).toEqual({ mimeType: "image/png", data: "final" });
  });

  it("tells a refusal from a failure", async () => {
    reply({ candidates: [{ finishReason: "IMAGE_SAFETY" }] });
    await expect(make()).rejects.toThrow(BlockedError);
    reply({ promptFeedback: { blockReason: "PROHIBITED_CONTENT" } });
    await expect(make()).rejects.toThrow(BlockedError);
    reply({ candidates: [{ finishReason: "NO_IMAGE" }] });
    await expect(make()).rejects.toThrow(ProviderError);
    reply({}, 429);
    await expect(make()).rejects.toMatchObject({ status: 429 });
  });
});

it("makes a small JPEG that says it was made with AI", async () => {
  const picture = await sharp({
    create: { width: 1200, height: 896, channels: 3, background: "#3377aa" },
  })
    .png()
    .toBuffer();
  const labelled = await labelPicture(picture);
  const { format, width, height, xmp } = await sharp(labelled).metadata();
  expect({ format, width }).toEqual({ format: "jpeg", width: 1024 });
  expect(height).toBe(Math.round((1024 * 896) / 1200) + 52);
  expect(xmp?.toString()).toContain("trainedAlgorithmicMedia");
  // The strip below the picture has words on it.
  const strip = await sharp(labelled)
    .extract({ left: 0, top: height! - 52, width: 600, height: 52 })
    .greyscale()
    .stats();
  expect(strip.channels[0].min).toBeLessThan(80);
});
