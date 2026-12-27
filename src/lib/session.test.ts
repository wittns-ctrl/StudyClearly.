import { describe, expect, it } from "vitest";
import { cookieOptions, hasEnded, idleStage, isLogInCookie, keepCookie } from "./session";

const MINUTE = 60_000;
const NOW = 1_800_000_000_000;

describe("hasEnded", () => {
  it.each([
    ["just now", String(NOW), false],
    ["30 minutes ago", String(NOW - 30 * MINUTE), false],
    ["37 minutes ago", String(NOW - 37 * MINUTE), true],
    ["never", undefined, true],
    ["empty", "", true],
    ["not a time", "soon", true],
    ["another server's clock", String(NOW + 10_000), false],
    ["far in the future", String(NOW + 60 * MINUTE), true],
  ])("%s", (_name, seen, ended) => {
    expect(hasEnded(seen, NOW)).toBe(ended);
  });
});

it("asks a minute before it logs out", () => {
  expect(idleStage(28 * MINUTE)).toBe("active");
  expect(idleStage(29 * MINUTE)).toBe("ask");
  expect(idleStage(30 * MINUTE)).toBe("over");
});

describe("cookieOptions", () => {
  it("lets a log-in end with the browser, unless it is kept", () => {
    const options = { path: "/", maxAge: 1000, expires: new Date() };
    expect(cookieOptions(options, false)).toEqual({ path: "/" });
    expect(cookieOptions(options, true)).toEqual(options);
  });

  it("still removes cookies", () => {
    expect(cookieOptions({ maxAge: 0 }, false)).toEqual({ maxAge: 0 });
    expect(keepCookie(false).options.maxAge).toBe(0);
  });
});

it("knows a log-in from the secret for Google", () => {
  expect(isLogInCookie("sb-abc-auth-token")).toBe(true);
  expect(isLogInCookie("sb-abc-auth-token.1")).toBe(true);
  expect(isLogInCookie("sb-abc-auth-token-code-verifier")).toBe(false);
  expect(isLogInCookie("sidebar")).toBe(false);
});
