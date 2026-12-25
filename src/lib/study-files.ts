import "server-only";
import { BlockedError } from "@/lib/ai/provider";
import { RefusedError } from "@/lib/ai/generate";
import { REFUSAL } from "@/lib/ai/settings";
import { questionLimitMessage, type PlanId } from "@/lib/plans";
import type { StudyFailure } from "@/lib/quiz-client";
import { dropFileStudy } from "@/lib/quizzes";
import {
  discardUpload,
  readUpload,
  UploadError,
  uploadErrorMessage,
  type Attachment,
} from "@/lib/uploads";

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

/**
 * Makes something from an upload that was counted already, then deletes the file. If we fail,
 * `giveBack` returns the question and the file stays for another try. A file that was refused
 * stays counted.
 */
export async function withFile<T>(
  userId: string,
  uploadId: string,
  giveBack: () => Promise<unknown>,
  make: (attachment: Attachment) => Promise<T>,
): Promise<T | StudyFailure> {
  const discard = () => discardUpload(userId, uploadId).catch((cause) => console.error(cause));
  try {
    const result = await make(await readUpload(userId, uploadId));
    await discard();
    return result;
  } catch (error) {
    if (error instanceof RefusedError || error instanceof BlockedError) {
      await dropFileStudy(userId, uploadId).catch((cause) => console.error(cause));
      await discard();
      return {
        code: "refused",
        error: error instanceof RefusedError ? error.message : REFUSAL,
      };
    }
    await giveBack().catch((cause) => console.error(cause));
    if (!(error instanceof UploadError)) throw error;
    await discard();
    return fileLost(error);
  }
}
