import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Google sign-in ends here, with ?code= or ?error=. The code works only in the browser that
 * started, which holds the matching secret in a cookie.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  if (!code) {
    const isCancelled = params.get("error") === "access_denied";
    if (!isCancelled) console.error("Google sign-in failed:", params.get("error_code"));
    // The database refuses a second account for one inbox; see claim_inbox().
    if (params.get("error_description")?.includes("Database error saving new user")) {
      redirect("/login?notice=google-has-account");
    }
    redirect(`/login?notice=${isCancelled ? "google-cancelled" : "google-failed"}`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("Google sign-in failed:", error.code, error.message);
    // Going back to this address after signing in fails, but the person is signed in.
    const { data } = await supabase.auth.getClaims();
    redirect(data ? "/" : "/login?notice=google-failed");
  }
  // The home page sends new accounts on to onboarding.
  redirect("/");
}
