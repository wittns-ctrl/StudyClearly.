import { describe, expect, it } from "vitest";
import { isLight, readMessage } from "./messages";
import { pageScript } from "./page-script";

const KEY = "secret";
const read = (message: object) => readMessage(JSON.stringify({ key: KEY, ...message }), KEY);

describe("readMessage", () => {
  it("reads what Sage's pages send", () => {
    expect(read({ type: "moved" })).toEqual({ type: "moved" });
    expect(read({ type: "colour", rgb: [1, 2, 255] })).toEqual({
      type: "colour",
      rgb: [1, 2, 255],
    });
    expect(read({ type: "speak", id: 1, text: "Hello", voice: "en" })).toEqual({
      type: "speak",
      id: 1,
      text: "Hello",
      voice: "en",
    });
  });

  it("refuses a message without the right key", () => {
    expect(read({ type: "moved", key: "guess" })).toBeNull();
    expect(readMessage('{"type":"moved"}', KEY)).toBeNull();
  });

  it.each(["", "null", "7", "[]", "{", '"text"'])("survives %s", (raw) => {
    expect(readMessage(raw, KEY)).toBeNull();
  });

  it("refuses broken parts", () => {
    expect(read({ type: "colour", rgb: [1, 2, 256] })).toBeNull();
    expect(read({ type: "speak", id: 1, text: "", voice: "en" })).toBeNull();
    expect(read({ type: "file", name: "a.pdf", mime: "application/pdf" })).toBeNull();
    expect(read({ type: "delete-everything" })).toBeNull();
  });

  it("never lets a file name lead to another folder", () => {
    const file = { type: "file", mime: "application/pdf", base64: "AAAA" };
    expect(read({ ...file, name: "../../secret.pdf" })).toMatchObject({ name: "secret.pdf" });
    expect(read({ ...file, name: "Cells and energy.pdf" })).toMatchObject({
      name: "Cells and energy.pdf",
    });
    expect(read({ ...file, name: "/" })).toMatchObject({ name: "Sage file" });
  });
});

describe("isLight", () => {
  it("tells the light themes from the dark one", () => {
    expect(isLight([233, 240, 218])).toBe(true);
    expect(isLight([15, 26, 20])).toBe(false);
  });
});

describe("pageScript", () => {
  it("is a script that a browser can read", () => {
    expect(() => new Function(pageScript('a"b'))).not.toThrow();
  });
});
