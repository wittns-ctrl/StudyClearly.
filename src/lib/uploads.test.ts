import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { parseAiJson, saysUnusable } from "./quiz";
import { toAttachment } from "./uploads";

const bytes = (...values: number[]) => new Uint8Array([...values, ...Array(16).fill(0)]);

async function pdf(pages: number) {
  const document = await PDFDocument.create();
  for (let page = 0; page < pages; page += 1) document.addPage();
  return document.save();
}

describe("toAttachment", () => {
  it("goes by what is in the file, not by its name", async () => {
    const photo = await toAttachment("image", "a.png", bytes(0xff, 0xd8, 0xff));
    expect(photo).toMatchObject({ kind: "image", mimeType: "image/jpeg" });
    for (const kind of ["image", "pdf", "word"] as const) {
      await expect(toAttachment(kind, "a", bytes(0x4d, 0x5a))).rejects.toThrow("unreadable");
    }
  });

  it("reads the first 20 pages of a PDF, and says how many were left out", async () => {
    expect(await toAttachment("pdf", "a.pdf", await pdf(20))).toMatchObject({ pagesLeftOut: 0 });
    const long = await toAttachment("pdf", "a.pdf", await pdf(23));
    expect(long).toMatchObject({ pagesLeftOut: 3 });
    if (long.kind !== "pdf") throw new Error("not a PDF");
    const sent = await PDFDocument.load(Buffer.from(long.data, "base64"));
    expect(sent.getPageCount()).toBe(20);
  });
});

it("knows when the AI found nothing to learn from", () => {
  expect(saysUnusable(parseAiJson('{"usable": false}'))).toBe(true);
  expect(saysUnusable(parseAiJson('{"usable": true, "topic": "x"}'))).toBe(false);
  // Anything else goes through the normal checks.
  expect(saysUnusable(parseAiJson("no"))).toBe(false);
  expect(saysUnusable(parseAiJson('{"usable": "false"}'))).toBe(false);
});
