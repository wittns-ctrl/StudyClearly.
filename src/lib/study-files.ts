import "server-only";
import { after } from "next/server";
import { BlockedError } from "@/lib/ai/provider";
import { RefusedError } from "@/lib/ai/generate";
import { NOTHING_TO_LEARN, REFUSAL } from "@/lib/ai/settings";
import { dropNoteStudy } from "@/lib/notes";
import { questionLimitMessage, type PlanId } from "@/lib/plans";
import type { StudyFailure } from "@/lib/quiz-client";
import { dropFileStudy, refundStudyTool, takeStudyTool } from "@/lib/quizzes";
import { discardUpload, UploadError, uploadErrorMessage, type Attachment } from "@/lib/uploads";

// Shared by the routes that make things from a learner's files, notes and essays.

export const limitReached = (plan: PlanId): StudyFailure => ({
  code: "limit",
  error: questionLimitMessage(plan),
  ...(plan === "pro" ? {} : { offer: "plans" }),
});

export const fileLost = (error = new UploadError("lost")): StudyFailure => ({
  code: "file",
  error: uploadErrorMessage(error),
});

/** Starts work whose result may not be needed, so that a failure only matters once awaited. */
export function early<T>(work: Promise<T>): Promise<T> {
  work.catch(() => {});
  return work;
}

/** The message for the learner, if a text was refused. */
export const refusalOf = (error: unknown) =>
  error instanceof RefusedError ? error.message : error instanceof BlockedError ? REFUSAL : null;

/**
 * Makes something from an upload that was counted already, then deletes the file once the reply
 * is on its way. `reading` is readUpload(), started early because the database is far away. If we fail,
 * `giveBack` returns the question and the file stays for another try. A file that was refused
 * stays counted.
 */
export async function withFile<T>(
  userId: string,
  uploadId: string,
  reading: Promise<Attachment>,
  giveBack: () => Promise<unknown>,
  make: (attachment: Attachment) => Promise<T>,
): Promise<T | StudyFailure> {
  const discard = () =>
    after(() => discardUpload(userId, uploadId).catch((cause) => console.error(cause)));
  try {
    const result = await make(await reading);
    discard();
    return result;
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal) {
      await dropFileStudy(userId, uploadId).catch((cause) => console.error(cause));
      discard();
      return { code: "refused", error: refusal };
    }
    await giveBack().catch((cause) => console.error(cause));
    if (!(error instanceof UploadError)) throw error;
    discard();
    return fileLost(error);
  }
}

export const NOTE_TOO_SHORT: StudyFailure = {
  code: "refused",
  error: "This note is very short. Write a few sentences first, then try again.",
};

/** The same for a note, which stays. It is read like a file: only as material. */
export async function withNote<T>(
  userId: string,
  note: { id: string; title: string; content: string },
  giveBack: () => Promise<unknown>,
  make: (attachment: Attachment) => Promise<T>,
): Promise<T | StudyFailure> {
  try {
    const text = `${note.title}\n\n${note.content}`;
    return await make({ kind: "word", name: note.title, text });
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal) {
      await dropNoteStudy(userId, note.id).catch((cause) => console.error(cause));
      return {
        code: "refused",
        error:
          refusal === NOTHING_TO_LEARN
            ? "Sage could not find anything to study in this note. Write a little more, then try again."
            : refusal,
      };
    }
    await giveBack().catch((cause) => console.error(cause));
    throw error;
  }
}

/** Runs something that counts as a study tool, and gives it back if it fails. */
export async function withStudyTool<T>(
  userId: string,
  run: () => Promise<T>,
): Promise<T | StudyFailure> {
  if (!(await takeStudyTool(userId))) {
    return {
      code: "limit",
      error:
        "You have used all your marking and explanations for today. You can still ask questions.",
    };
  }
  try {
    return await run();
  } catch (error) {
    // A refused text stays counted, like a refused question.
    if (!(error instanceof RefusedError)) {
      await refundStudyTool(userId).catch((cause) => console.error(cause));
    }
    throw error;
  }
}
