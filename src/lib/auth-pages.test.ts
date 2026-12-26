import { describe, expect, it } from "vitest";
import { isAuthPage } from "./auth-pages";

describe("isAuthPage", () => {
  it.each(["/login", "/signup", "/forgot-password", "/reset-password"])("knows %s", (path) => {
    expect(isAuthPage(path)).toBe(true);
  });

  it.each(["/", "/settings", "/chats", "/onboarding", "/login/other"])("leaves %s", (path) => {
    expect(isAuthPage(path)).toBe(false);
  });
});
