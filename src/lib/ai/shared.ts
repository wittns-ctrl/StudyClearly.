import "server-only";
import { readSharedCheck } from "@/lib/group";
import { parseAiJson } from "@/lib/quiz";
import { generate, RefusedError, screened } from "./generate";
import { SHARED_TEXT_PROMPT, SHARED_TEXT_SCHEMA } from "./settings";

/** Checks a text that other learners will see. Returns what is wrong with it, or null. */
export async function checkShared(text: string): Promise<string | null> {
  try {
    const { problem } = await screened([text], (cancel) =>
      generate(
        SHARED_TEXT_PROMPT,
        JSON.stringify({ text }),
        (reply) => readSharedCheck(parseAiJson(reply)),
        cancel,
        SHARED_TEXT_SCHEMA,
      ),
    );
    return problem;
  } catch (error) {
    if (error instanceof RefusedError) return error.message;
    throw error;
  }
}
