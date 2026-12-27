// How long a log-in lasts. Learners share computers, so by default it ends when the browser closes,
// or after half an hour without activity. "Keep me logged in" turns both off for one browser.

/** "1" when the learner ticked "Keep me logged in". */
export const KEEP_COOKIE = "sage-keep";
/** When Sage last heard from a browser that is not kept logged in. */
export const SEEN_COOKIE = "sage-seen";

const MINUTE = 60_000;
/** The page asks "Are you still there?" */
export const ASK_AFTER = 29 * MINUTE;
export const LOG_OUT_AFTER = 30 * MINUTE;
/** While someone is active, the page tells the server this often. */
export const TELL_EVERY = 5 * MINUTE;
/** The server waits longer than the page, because it can hear of the last activity late. */
const SERVER_LIMIT = LOG_OUT_AFTER + TELL_EVERY + MINUTE;

const YEAR = 365 * 24 * 60 * 60;
const OURS = { path: "/", sameSite: "lax", httpOnly: true } as const;

type Options = { maxAge?: number; expires?: Date | number };
export type SessionCookie = {
  name: string;
  value: string;
  options: Options & { path?: string; sameSite?: boolean | "lax" | "strict" | "none" };
};

/** Supabase's log-in, which it may cut into parts. Not the secret it keeps while Google is open. */
export const isLogInCookie = (name: string) => /^sb-.+-auth-token(\.\d+)?$/.test(name);

export function idleStage(idle: number): "active" | "ask" | "over" {
  if (idle >= LOG_OUT_AFTER) return "over";
  return idle >= ASK_AFTER ? "ask" : "active";
}

/** Whether a log-in that is not kept has ended. One that nobody has seen has ended too. */
export function hasEnded(seen: string | undefined, now: number) {
  const idle = now - Number(seen || NaN);
  // A little in the future is only two servers' clocks.
  return !(idle > -MINUTE && idle <= SERVER_LIMIT);
}

/** Without an end date, the browser forgets a cookie when it closes. */
export function cookieOptions<T extends Options>(options: T, keep: boolean): T {
  // 0 removes the cookie.
  if (keep || options.maxAge === 0) return options;
  const short = { ...options };
  delete short.maxAge;
  delete short.expires;
  return short;
}

export const keepCookie = (keep: boolean): SessionCookie => ({
  name: KEEP_COOKIE,
  value: keep ? "1" : "",
  options: { ...OURS, maxAge: keep ? YEAR : 0 },
});

export const seenCookie = (now: number): SessionCookie => ({
  name: SEEN_COOKIE,
  value: String(now),
  options: OURS,
});
