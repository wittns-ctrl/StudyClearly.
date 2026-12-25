"use client";

import { prepareFileUpload } from "@/app/upload-actions";
import type { StudyFailure } from "@/lib/quiz-client";
import { attachmentKind, MAX_IMAGE_SIDE, MAX_UPLOAD_BYTES, UPLOAD_TYPES } from "@/lib/upload-rules";

export type UploadResult = { uploadId: string } | { error: string; upgrade?: boolean };

const WORD_TYPE = Object.keys(UPLOAD_TYPES).find((type) => UPLOAD_TYPES[type] === "word")!;

/** The file's type, trusting the name for Word files, which some browsers leave untyped. */
export function fileType(file: File): string {
  if (file.type) return file.type;
  return /\.docx$/i.test(file.name) ? WORD_TYPE : "";
}

/** A message if the file cannot be sent, before anything is uploaded. */
export function checkFile(file: File): string | null {
  const type = fileType(file);
  // Photos in other formats are converted to JPEG before sending.
  if (!attachmentKind(type) && !type.startsWith("image/")) {
    return "Choose a photo, a PDF or a Word file (.docx).";
  }
  // Large photos are shrunk, so only other files must fit as they are.
  if (!type.startsWith("image/") && file.size > MAX_UPLOAD_BYTES) {
    return "Files can be up to 10 MB.";
  }
  return null;
}

/** Shrinks a photo so it uploads quickly on slow connections. */
async function shrinkImage(file: File): Promise<File | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null; // A format this browser cannot open, such as HEIC on some computers.
  }
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) return null;
  // White behind transparent parts, since JPEG has no transparency.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  if (!blob) return null;
  const name = `${file.name.replace(/\.[^.]*$/, "") || "photo"}.jpg`;
  return new File([blob], name, { type: "image/jpeg" });
}

/** Sends a file for a question. The server decides what is accepted. */
export async function uploadFile(original: File): Promise<UploadResult> {
  const problem = checkFile(original);
  if (problem) return { error: problem };

  let file = original;
  if (fileType(original).startsWith("image/")) {
    const shrunk = await shrinkImage(original);
    // Always send the redrawn copy: it is smaller, and drops hidden details such as location.
    if (shrunk) file = shrunk;
    else if (!attachmentKind(original.type)) {
      return { error: "This photo could not be opened. Try a JPG or PNG photo." };
    }
  }
  if (file.size > MAX_UPLOAD_BYTES) return { error: "Files can be up to 10 MB." };

  const type = fileType(file);
  const prepared = await prepareFileUpload({ name: file.name, type, size: file.size });
  if ("error" in prepared) return prepared;
  try {
    const response = await fetch(prepared.url, {
      method: "PUT",
      headers: { "Content-Type": type, "x-upsert": "false" },
      body: file,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch {
    return { error: "Could not send your file. Check your connection and try again." };
  }
  return { uploadId: prepared.uploadId };
}

/** Files sent for a quiz or flashcards, so that trying again does not send them again. */
const sent = new WeakMap<File, string>();

/** Sends a file for a quiz or flashcards, once. */
export async function uploadForStudy(file: File): Promise<{ uploadId: string } | StudyFailure> {
  const known = sent.get(file);
  if (known) return { uploadId: known };
  const result = await uploadFile(file).catch(() => ({
    error: "Could not send your file. Check your connection and try again.",
  }));
  if ("uploadId" in result) {
    sent.set(file, result.uploadId);
    return result;
  }
  return "upgrade" in result
    ? { code: "limit", error: result.error, ...(result.upgrade && { offer: "plans" }) }
    : { code: "failed", error: result.error };
}

/** The server deletes a file once it is used or refused, so the next quiz or set needs it again. */
export function forgetIfUsed(file: File, result: object | StudyFailure) {
  const code = "error" in result && "code" in result ? result.code : null;
  if (code === null || code === "file" || code === "refused") sent.delete(file);
}
