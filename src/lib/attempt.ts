import "server-only";

/** Runs what a server action does. Our own failures are logged, and the learner can try again. */
export async function attempt<T>(work: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await work();
  } catch (error) {
    console.error("Action failed:", error instanceof Error ? error.message : error);
    return { error: "Something went wrong. Please try again." };
  }
}
