// Asking by voice: what the browser and /api/speech agree on.

export const MAX_RECORDING_SECONDS = 60;
/** A minute of speech is about 200 KB. Some browsers choose a higher quality themselves. */
export const MAX_RECORDING_BYTES = 1_500_000;
/** Plenty for speech, and light on slow connections. */
export const RECORDING_BITS_PER_SECOND = 24_000;

/** The kind of recording, from its first bytes, or null. Browsers make one of these. */
export function recordingType(bytes: Uint8Array): string | null {
  const has = (from: number, text: string) =>
    [...text].every((letter, index) => bytes[from + index] === letter.charCodeAt(0));
  if (has(0, "\x1a\x45\xdf\xa3")) return "audio/webm";
  if (has(0, "OggS")) return "audio/ogg";
  if (has(4, "ftyp")) return "audio/mp4";
  return null;
}

export type SpeechReply = { text: string } | { error: string };

/** Sends a recording and returns its words. */
export async function requestText(recording: Blob, signal: AbortSignal): Promise<SpeechReply> {
  try {
    const response = await fetch("/api/speech", { method: "POST", body: recording, signal });
    return await response.json();
  } catch {
    return { error: "The connection was lost. Check it and try again." };
  }
}
