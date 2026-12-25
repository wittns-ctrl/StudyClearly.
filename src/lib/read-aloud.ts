import { plainText } from "@/lib/files/plain";

// What is said when an answer is read aloud, and which voice says it.

/** Some browsers stop in the middle of a longer piece. */
const MAX_PIECE = 180;

/** Code and drawings, which make no sense aloud. */
const FENCED = /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|$(?![\s\S]))/gm;

/** The words of an answer, in pieces to be said one after the other. */
export function toPieces(markdown: string): string[] {
  return plainText(markdown.replace(FENCED, ""))
    .split("\n")
    .map((line) =>
      line
        .replace(/^\s*- /, "")
        .replaceAll(" | ", ", ")
        .trim(),
    )
    .flatMap((line) => line.split(/(?<=[^\d\s][.!?…:;])\s+|(?<=[。！？])/u))
    .flatMap(shorten)
    .filter((piece) => /[\p{L}\p{N}]/u.test(piece));
}

/** Cuts at a comma or a space, as near to the limit as it can. */
function shorten(piece: string): string[] {
  if (piece.length <= MAX_PIECE) return [piece.trim()];
  const start = piece.slice(0, MAX_PIECE);
  const at = Math.max(start.lastIndexOf(", ") + 1, start.lastIndexOf("，") + 1);
  const cut =
    at > MAX_PIECE / 3 ? at : start.lastIndexOf(" ") > 0 ? start.lastIndexOf(" ") : MAX_PIECE;
  return [piece.slice(0, cut).trim(), ...shorten(piece.slice(cut).trim())];
}

type Voice = Pick<SpeechSynthesisVoice, "lang" | "localService" | "default">;

/**
 * A voice for a language that is on the device itself. The others send the text to a company
 * that we have no agreement with. `wanted` lists the learner's own languages, such as "en-GB".
 */
export function pickVoice<T extends Voice>(
  voices: T[],
  language: string,
  wanted: readonly string[],
): T | null {
  // Android writes "en_GB".
  const tag = (voice: T) => voice.lang.replace("_", "-").toLowerCase();
  const fitting = voices.filter(
    (voice) => voice.localService && tag(voice).split("-")[0] === language,
  );
  const own = wanted.map((name) => name.toLowerCase());
  return (
    fitting.find((voice) => own.includes(tag(voice))) ??
    fitting.find((voice) => voice.default) ??
    fitting[0] ??
    null
  );
}
