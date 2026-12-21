// Next.js runs this once when the server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { setDefaultAutoSelectFamilyAttemptTimeout } = await import("node:net");
    // Node allows 250 ms to connect to each address. On a slower connection that
    // makes requests to the AI provider and Supabase fail at random.
    setDefaultAutoSelectFamilyAttemptTimeout(2_500);
  }
}
