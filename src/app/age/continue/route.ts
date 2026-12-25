import { redirect } from "next/navigation";
import { readAccess } from "@/lib/age";
import { createClient } from "@/lib/supabase/server";

/** Gets a new log-in token after a parent agreed or the age question was answered elsewhere. */
export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.refreshSession();
  if (readAccess(data.session?.user.app_metadata).state === "ready") redirect("/");
  // Logging in again always gives a new token, and going back to /age could go round in circles.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
