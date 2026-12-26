// Next.js runs this once when the server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { setDefaultAutoSelectFamilyAttemptTimeout } = await import("node:net");
    // Node allows 250 ms to connect to each address. On a slower connection that
    // makes requests to the AI provider and Supabase fail at random.
    setDefaultAutoSelectFamilyAttemptTimeout(2_500);

    const { Agent, setGlobalDispatcher } = await import("undici");
    // Node closes an unused connection after 4 seconds, and opening one can take longer than a
    // second. Both services still answered on one that was quiet for 100 seconds.
    setGlobalDispatcher(new Agent({ keepAliveTimeout: KEEP_CONNECTION_MS }));
  }
}

const KEEP_CONNECTION_MS = 90_000;
