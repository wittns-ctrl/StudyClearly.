// Which addresses open inside the app, and the way to Google and back.

/**
 * The website that the app shows. When Sage gets its own domain, change it here and publish again.
 * EXPO_PUBLIC_SITE_URL can point a test at a copy on this computer.
 */
export const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "https://sage-seven-theta.vercel.app";

/** Google sign-in comes back to the app here. It must be in Supabase's redirect URLs. */
export const APP_RETURN = "sage://auth/callback";

/**
 * - app: a page or a part of Sage
 * - google: the start of "Continue with Google"
 * - outside: for the phone's browser, mail or phone app
 * - never: anything else
 */
export type Place = "app" | "google" | "outside" | "never";

const OUTSIDE = ["https:", "http:", "mailto:", "tel:"];
/** Pages that Sage makes itself, such as the preview of a learner's HTML. */
const MADE_HERE = ["about:", "blob:", "data:"];

export function placeOf(address: string, isWholePage: boolean): Place {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return "never";
  }
  if (isOwnPage(address)) return "app";
  if (!isWholePage) return MADE_HERE.includes(url.protocol) ? "app" : "never";
  if (address === "about:blank") return "app";
  if (isGoogleStart(url)) return "google";
  return OUTSIDE.includes(url.protocol) ? "outside" : "never";
}

export function isOwnPage(address: string) {
  return address === SITE_URL || address.startsWith(`${SITE_URL}/`);
}

const isGoogleStart = (url: URL) =>
  url.protocol === "https:" &&
  url.hostname.endsWith(".supabase.co") &&
  url.pathname === "/auth/v1/authorize";

/**
 * Google refuses to work inside apps, so the phone's browser opens this address and comes back to
 * the app. Only the app can use the code that it brings, because the matching secret is in a
 * cookie of the page that started.
 */
export function toGoogle(address: string): string {
  const url = new URL(address);
  url.searchParams.set("redirect_to", APP_RETURN);
  return url.toString();
}

/** The page of Sage that finishes the sign-in, or null if this is not an answer from Google. */
export function fromGoogle(address: string): string | null {
  if (address !== APP_RETURN && !address.startsWith(`${APP_RETURN}?`)) return null;
  // Supabase can repeat an error after a #, which the website does not need.
  const query = address.slice(APP_RETURN.length).split("#")[0];
  return `${SITE_URL}/auth/callback${query}`;
}

export const GOOGLE_CANCELLED = `${SITE_URL}/login?notice=google-cancelled`;
