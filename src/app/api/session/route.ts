import { logOutHere } from "@/lib/supabase/server";

/** The learner is still active on a page that asks for nothing. src/proxy.ts notes the time. */
export function POST() {
  return new Response(null, { status: 204 });
}

/** Logs out this browser after half an hour without activity. */
export async function DELETE() {
  await logOutHere();
  return new Response(null, { status: 204 });
}
