import "server-only";
import { after } from "next/server";
import { BlockedError } from "@/lib/ai/provider";
import { RefusedError } from "@/lib/ai/generate";
import { REFUSAL } from "@/lib/ai/settings";
import { questionLimitMessage, type PlanId } from "@/lib/plans";
import type { StudyFailure } from "@/lib/quiz-client";
import { dropFileStudy } from "@/lib/quizzes";
import { discardUpload, UploadError, uploadErrorMessage, type Attachment } from "@/lib/uploads";

// Shared by the quiz and flashcard routes.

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
    if (error instanceof RefusedError || error instanceof BlockedError) {
      await dropFileStudy(userId, uploadId).catch((cause) => console.error(cause));
      discard();
      return {
        code: "refused",
        error: error instanceof RefusedError ? error.message : REFUSAL,
      };
    }
    await giveBack().catch((cause) => console.error(cause));
    if (!(error instanceof UploadError)) throw error;
    discard();
    return fileLost(error);
  }
}
