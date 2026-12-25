import "server-only";
import { provider } from "./answer";
import { ProviderError, type FilePart } from "./provider";
import { MODELS } from "./settings";

/** A minute of speech takes about 3 seconds. */
const TIMEOUT_MS = 15_000;

/** The words of a recording, or "" if nobody speaks. Tries the models one after the other. */
export async function transcribe(recording: FilePart): Promise<string> {
  let failure: unknown = new ProviderError("No model can turn speech into text");
  for (const model of MODELS.speech) {
    try {
      const text = await provider.transcribe(model, recording, AbortSignal.timeout(TIMEOUT_MS));
      return text.replace(/\s+/g, " ").trim();
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      console.warn("Speech attempt failed:", error.message);
      failure = error;
    }
  }
  throw failure;
}
