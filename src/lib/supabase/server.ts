import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cookieOptions, isLogInCookie, KEEP_COOKIE, keepCookie, seenCookie } from "@/lib/session";

/**
 * Create a new client for every request; never share one between requests. Whoever starts a log-in
 * says whether to keep it; without `keep`, the choice made earlier in this browser stays.
 */
export async function createClient({ keep }: { keep?: boolean } = {}) {
  const cookieStore = await cookies();
  // Supabase reads the clock to check token expiry, which Next forbids while prefetching.
  await io();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(cookiesToSet) {
          try {
            const isKept = keep ?? cookieStore.get(KEEP_COOKIE)?.value === "1";
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, cookieOptions(options, isKept));
            }
            if (!cookiesToSet.some(({ name, value }) => isLogInCookie(name) && value)) return;
            for (const { name, value, options } of [keepCookie(isKept), seenCookie(Date.now())]) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server Components cannot set cookies. src/proxy.ts refreshes the session.
          }
        },
      },
    },
  );
}

/** Logs out this browser, also when Supabase cannot be reached: it then keeps its cookies. */
export async function logOutHere() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) console.error("Could not end the session at Supabase:", error.message);
  const cookieStore = await cookies();
  for (const { name } of cookieStore.getAll()) {
    if (isLogInCookie(name) || name === KEEP_COOKIE) cookieStore.delete(name);
  }
}
