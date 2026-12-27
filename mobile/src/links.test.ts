import { describe, expect, it } from "vitest";
import { APP_RETURN, fromGoogle, placeOf, SITE_URL, toGoogle } from "./links";

const GOOGLE =
  "https://project.supabase.co/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2Fsite%2Fauth%2Fcallback&code_challenge=abc&prompt=select_account";

describe("placeOf", () => {
  it.each([
    [SITE_URL, "app"],
    [`${SITE_URL}/chats?q=a#b`, "app"],
    ["about:blank", "app"],
    [GOOGLE, "google"],
    ["https://en.wikipedia.org/wiki/Cell", "outside"],
    ["mailto:help@example.com", "outside"],
    // Looks like Sage, but is not.
    [`${SITE_URL}.evil.com/login`, "outside"],
    ["https://supabase.co.evil.com/auth/v1/authorize", "outside"],
    ["javascript:alert(1)", "never"],
    ["file:///data/secret", "never"],
    ["intent://scan#Intent;end", "never"],
    ["", "never"],
  ])("opens %s in: %s", (address, place) => {
    expect(placeOf(address, true)).toBe(place);
  });

  it("keeps a frame inside a page from opening anything but Sage's own content", () => {
    expect(placeOf(`${SITE_URL}/canvas/sandbox.html`, false)).toBe("app");
    expect(placeOf("about:srcdoc", false)).toBe("app");
    expect(placeOf("https://example.com", false)).toBe("never");
    expect(placeOf("mailto:help@example.com", false)).toBe("never");
  });
});

describe("Google sign-in", () => {
  it("comes back to the app and keeps everything else", () => {
    const url = new URL(toGoogle(GOOGLE));
    expect(url.searchParams.get("redirect_to")).toBe(APP_RETURN);
    expect(url.searchParams.get("code_challenge")).toBe("abc");
    expect(url.searchParams.get("prompt")).toBe("select_account");
  });

  it("ends on the website's own page", () => {
    expect(fromGoogle(`${APP_RETURN}?code=123`)).toBe(`${SITE_URL}/auth/callback?code=123`);
    expect(fromGoogle(`${APP_RETURN}?error=access_denied#error=access_denied`)).toBe(
      `${SITE_URL}/auth/callback?error=access_denied`,
    );
  });

  it("ignores other addresses", () => {
    expect(fromGoogle("sage://auth/callback.evil?code=1")).toBeNull();
    expect(fromGoogle("https://example.com/?code=1")).toBeNull();
  });
});
