import "server-only";
import type { EducationLevel } from "@/lib/preferences";
import { parseAiJson, saysUnusable } from "@/lib/quiz";
import type { Attachment } from "@/lib/uploads";
import { filesOf, provider, screen } from "./answer";
import { ProviderError, type FilePart, type JsonSchema } from "./provider";
import { firstToAnswer } from "./race";
import {
  fileSchema,
  fileStudyPrompt,
  knownTopicsPrompt,
  LEVEL_PROMPTS,
  MODELS,
  NOTHING_TO_LEARN,
  SCREEN_WHILE_ANSWERING,
} from "./settings";

// Whole replies that are checked before anyone sees them, for quizzes and flashcards.

/** Bad output is asked for once more. */
const MAX_BAD_REPLIES = 2;
/** Busy services sometimes stop halfway, so allow for that too. */
const MAX_ATTEMPTS = 3;

/** The text was refused by the safety check. The message is for the learner. */
export class RefusedError extends Error {}

/** Adds the learner's topic names to a prompt that names a topic. */
export const withTopics = (prompt: string, names: string[]) =>
  names.length > 0 ? `${prompt}\n\n${knownTopicsPrompt(names)}` : prompt;

export const levelPrompt = (level: EducationLevel | null) => LEVEL_PROMPTS[level ?? "not_sure"];

/**
 * Checks the texts, then writes. With some providers both start at once to save time, and the
 * result is dropped if the check fails; see SCREEN_WHILE_ANSWERING.
 */
export async function screened<T>(
  texts: string[],
  write: (cancel: AbortSignal) => Promise<T>,
  files: FilePart[] = [],
): Promise<T> {
  const cancel = new AbortController();
  if (texts.length + files.length === 0) return write(cancel.signal);
  const early = SCREEN_WHILE_ANSWERING ? write(cancel.signal) : null;
  // A failure is dealt with below, once the screening has finished.
  early?.catch(() => {});
  try {
    const refusal = await screen(texts, files);
    if (refusal) throw new RefusedError(refusal);
  } catch (error) {
    cancel.abort();
    throw error;
  }
  return early ?? write(cancel.signal);
}

/** The reply was complete, but not what was asked for. */
class BadReplyError extends ProviderError {}

/** Asks for a whole reply and checks it with `read`, which returns null for bad output. */
export async function generate<T>(
  prompt: string,
  content: string,
  read: (text: string) => T | null,
  cancel: AbortSignal,
  schema?: JsonSchema,
  files: FilePart[] = [],
): Promise<T> {
  const messages = [
    { role: "system" as const, content: prompt },
    { role: "user" as const, content, files },
  ];
  const models = files.length > 0 ? MODELS.files : MODELS.normal;
  let badReplies = 0;
  for (let attempt = 1; ; attempt += 1) {
    try {
      const { firstText, rest } = await firstToAnswer(models, async (model, signal) => {
        cancel.throwIfAborted();
        const stream = provider.streamChat(
          model,
          messages,
          AbortSignal.any([signal, cancel]),
          schema,
        );
        const first = await stream.next();
        cancel.throwIfAborted();
        if (first.done) throw new ProviderError(`${model} returned an empty reply`);
        return { firstText: first.value, rest: stream };
      });
      let text = firstText;
      for await (const more of rest) text += more;
      const result = read(text);
      if (result === null) throw new BadReplyError("The model's reply did not have the right form");
      return result;
    } catch (error) {
      cancel.throwIfAborted();
      if (!(error instanceof ProviderError)) throw error;
      if (error instanceof BadReplyError) badReplies += 1;
      if (badReplies === MAX_BAD_REPLIES || attempt === MAX_ATTEMPTS) throw error;
      console.warn("Asking the AI again:", error.message);
    }
  }
}

/**
 * Makes something from a learner's file, which is screened first. Refused files and those with
 * nothing to learn from throw RefusedError.
 */
export async function generateFromFile<T>(
  prompt: string,
  attachment: Attachment,
  read: (value: unknown) => T | null,
  schema: Parameters<typeof fileSchema>[0],
): Promise<T> {
  const files = filesOf(attachment);
  // A Word file arrives as text, so it is screened as text.
  const text = attachment.kind === "word" ? attachment.text : "";
  const left = attachment.kind === "pdf" ? attachment.pagesLeftOut : 0;
  const result = await screened(
    text ? [text] : [],
    (cancel) =>
      generate(
        `${prompt}\n\n${fileStudyPrompt(left)}`,
        text || "The study material is attached.",
        (reply) => {
          const value = parseAiJson(reply);
          return saysUnusable(value) ? "unusable" : read(value);
        },
        cancel,
        fileSchema(schema),
        files,
      ),
    files,
  );
  if (result === "unusable") throw new RefusedError(NOTHING_TO_LEARN);
  return result;
}
