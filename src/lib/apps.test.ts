import { describe, expect, it } from "vitest";
import { appFor, APPS, inApp, inOrder } from "./apps";

describe("appFor", () => {
  it.each([
    ["Mozilla/5.0 (Linux; Android 15; Pixel 6) AppleWebKit/537.36 Chrome/143.0 Mobile", "android"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0", "windows"],
    ["Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0", "ubuntu"],
    ["Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0", "fedora"],
    // Chrome does not say which Linux it is on.
    ["Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/143.0", null],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19.0 Mobile Safari", null],
  ])("%s", (userAgent, app) => {
    expect(appFor(userAgent)).toBe(app);
  });
});

describe("inApp", () => {
  it("knows both apps from a browser", () => {
    expect(inApp("Mozilla/5.0 (Linux; Android 15; Pixel 6) Chrome/143.0 Mobile SageApp/1")).toBe(
      true,
    );
    expect(inApp("Mozilla/5.0 (X11; Linux x86_64) Chrome/144.0 Electron/45.8.2")).toBe(true);
    expect(inApp("Mozilla/5.0 (Linux; Android 15; Pixel 6) Chrome/143.0 Mobile")).toBe(false);
  });
});

describe("inOrder", () => {
  it("puts the visitor's own app first and keeps the others", () => {
    expect(inOrder("fedora").map(({ id }) => id)).toEqual([
      "fedora",
      "android",
      "windows",
      "ubuntu",
    ]);
    expect(inOrder(null)).toEqual(APPS);
  });
});
