"use server";

import { requireUser } from "@/lib/account";
import { dailyLimit } from "@/lib/answers";
import { prepareUpload, UploadError } from "@/lib/uploads";

export type PreparedUpload =
  { uploadId: string; url: string } | { error: string; upgrade?: boolean };

/**
 * Gives the browser a one-time URL to send a file to. The file is checked again when the
 * question is asked, and read only when its answer is written.
 */
export async function prepareFileUpload(file: {
  name: string;
  type: string;
  size: number;
}): Promise<PreparedUpload> {
  const user = await requireUser();
  // Do not take a file that cannot be asked about today.
  const limit = await dailyLimit(user.id);
  if (limit) return limit;
  try {
    return await prepareUpload(user.id, {
      name: String(file?.name ?? ""),
      type: String(file?.type ?? ""),
      size: Number(file?.size),
    });
  } catch (error) {
    if (error instanceof UploadError) {
      return {
        error:
          error.message === "size"
            ? "Files can be up to 10 MB."
            : "Choose a photo, a PDF or a Word file (.docx).",
      };
    }
    console.error("Could not prepare an upload:", error instanceof Error ? error.message : error);
    return { error: "Could not send your file. Please try again." };
  }
}
