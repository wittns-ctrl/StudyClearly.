import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  cookieOptions,
  hasEnded,
  isLogInCookie,
  KEEP_COOKIE,
  SEEN_COOKIE,
  seenCookie,
} from "@/lib/session";

// Keeps the Supabase session fresh, and ends one that is not kept after half an hour without
// activity. Pages and actions do their own access checks.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const isKept = request.cookies.get(KEEP_COOKIE)?.value === "1";
  const now = Date.now();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, cookieOptions(options, isKept));
          }
          for (const [key, value] of Object.entries(headers)) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  const logIn = () => request.cookies.getAll().filter(({ name }) => isLogInCookie(name));
  const isTimed = !isKept && logIn().length > 0;
  if (isTimed && hasEnded(request.cookies.get(SEEN_COOKIE)?.value, now)) {
    await supabase.auth.signOut({ scope: "local" });
    // Supabase keeps the cookies when it cannot be reached.
    const left = logIn();
    for (const { name } of left) request.cookies.delete(name);
    if (left.length > 0) response = NextResponse.next({ request });
    for (const { name } of left) response.cookies.delete(name);
    return response;
  }

  // Refreshes an expired session; makes no request when there is no session.
  await supabase.auth.getClaims();

  if (isTimed) {
    const { name, value, options } = seenCookie(now);
    response.cookies.set(name, value, options);
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|pyodide/|canvas/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
