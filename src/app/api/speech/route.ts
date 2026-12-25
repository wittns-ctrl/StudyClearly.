import { getUser } from "@/lib/account";
import { ProviderError } from "@/lib/ai/provider";
import { LIMITS } from "@/lib/ai/settings";
import { transcribe } from "@/lib/ai/speech";
import { call, callRepeatable } from "@/lib/answers";
import { MAX_QUESTION_LENGTH } from "@/lib/questions";
import { MAX_RECORDING_BYTES, recordingType, type SpeechReply } from "@/lib/recording";

export const maxDuration = 60;

const reply = (status: number, body: SpeechReply) => Response.json(body, { status });

/**
 * Turns a recording into text for the question box. The recording is held in memory only, and
 * neither it nor its words are stored or logged. The words are screened when they are asked.
 */
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return reply(401, { error: "Please log in again to continue." });
  // Refuse big ones before reading them.
  if (Number(request.headers.get("content-length")) > MAX_RECORDING_BYTES) return tooLong();
  const bytes = new Uint8Array(await request.arrayBuffer().catch(() => new ArrayBuffer(0)));
  if (bytes.length > MAX_RECORDING_BYTES) return tooLong();
  const mimeType = recordingType(bytes);
  if (!mimeType) {
    return reply(422, { error: "That recording could not be read. Try again, or type instead." });
  }

  try {
    const isCounted = await call<boolean>("use_recording", {
      p_user_id: user.id,
      p_limit: LIMITS.recordingsPerDay,
    });
    if (!isCounted) {
      return reply(429, {
        error: "You have used all your recordings for today. You can still type your questions.",
      });
    }
  } catch (error) {
    console.error("Could not count a recording:", error);
    return reply(500, { error: "Something went wrong. Please try again, or type instead." });
  }

  try {
    const text = await transcribe({ mimeType, data: Buffer.from(bytes).toString("base64") });
    if (!text) {
      return reply(422, {
        error: "Sage did not hear any words. Try again, a little closer to the microphone.",
      });
    }
    return reply(200, { text: text.slice(0, MAX_QUESTION_LENGTH) });
  } catch (error) {
    console.error("Speech failed:", error instanceof Error ? error.message : error);
    await callRepeatable("refund_recording", { p_user_id: user.id }).catch((cause) =>
      console.error(cause),
    );
    return reply(error instanceof ProviderError ? 503 : 500, {
      error: "Sage cannot listen right now. Please try again, or type instead.",
    });
  }
}

const tooLong = () => reply(413, { error: "That recording is too long. Try a shorter one." });
