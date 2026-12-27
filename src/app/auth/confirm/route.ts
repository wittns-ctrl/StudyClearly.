import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Email links land here in one of two forms:
// - token_hash, from the templates in supabase/templates. Works on any device.
// - code, from Supabase's default emails. Works only in the browser that asked for it.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const type = params.get("type") === "recovery" ? "recovery" : "email";
  const tokenHash = params.get("token_hash");
  const code = params.get("code");

  // Nobody was asked on this browser, and it may be shared.
  const supabase = await createClient({ keep: false });
  let confirmed = false;
  if (tokenHash) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    confirmed = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    confirmed = !error;
    // Supabase has already confirmed the email before sending a code, so on
    // another device the person only needs to log in.
    if (error && type === "email") redirect("/login?notice=confirmed");
  }

  if (!confirmed) {
    if (type === "recovery") redirect("/forgot-password?notice=link");
    // The link may have been opened twice, after the first time worked.
    const { data } = await supabase.auth.getClaims();
    // A reset link also confirms the email, so it gets a stuck account going again.
    redirect(data ? "/" : "/forgot-password?notice=confirm");
  }
  // The home page sends new accounts on to onboarding.
  redirect(type === "recovery" ? "/reset-password" : "/");
}
