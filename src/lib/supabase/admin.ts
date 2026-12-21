import "server-only";
import { createClient } from "@supabase/supabase-js";

// Uses the secret key, which bypasses row level security. Call it only from
// server code that has already checked what the user is allowed to do.
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
