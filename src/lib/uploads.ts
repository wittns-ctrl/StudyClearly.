import "server-only";
import { randomUUID } from "node:crypto";
import mammoth from "mammoth";
import { after } from "next/server";
import { PDFDocument } from "pdf-lib";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  attachmentKind,
  cleanFileName,
  MAX_PDF_PAGES,
  MAX_UPLOAD_BYTES,
  type AttachmentKind,
} from "@/lib/upload-rules";

// Files are kept only until their answer is written. Everything here uses the secret key,
// so every function checks that the upload belongs to the user it is given.

const BUCKET = "uploads";
/** Unused or failed uploads are removed after this long. */
const LIFETIME_MS = 60 * 60 * 1000;
const MAX_WORD_TEXT = 30_000;

/** What the AI receives for an attached file. */
export type Attachment =
  | { kind: "image"; name: string; mimeType: string; data: string }
  | { kind: "pdf"; name: string; data: string; pagesLeftOut: number }
  | { kind: "word"; name: string; text: string };

export class UploadError extends Error {}

/** Records an upload and returns a one-time URL the browser can send the file to. */
export async function prepareUpload(
  userId: string,
  file: { name: string; type: string; size: number },
): Promise<{ uploadId: string; url: string }> {
  const kind = attachmentKind(file.type);
  if (!kind) throw new UploadError("type");
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new UploadError("size");
  }
  const admin = createAdminClient();
  after(removeExpired);

  // Both at once: the database is far away.
  const path = `${userId}/${randomUUID()}`;
  const [{ data: row, error }, signed] = await Promise.all([
    admin
      .from("uploads")
      .insert({ user_id: userId, path, name: cleanFileName(file.name), kind })
      .select("id")
      .single(),
    admin.storage.from(BUCKET).createSignedUploadUrl(path),
  ]);
  if (error) throw new Error("Could not record the upload", { cause: error });
  if (signed.error) throw new Error("Could not create the upload URL", { cause: signed.error });
  return { uploadId: row.id, url: signed.data.signedUrl };
}

const FILE_LOST = "Your file could not be sent. Please attach it again.";

/** What to tell the learner when a file cannot be used. */
export function uploadErrorMessage(error: UploadError): string {
  if (error.message === "lost") return FILE_LOST;
  if (error.message === "empty") {
    return "That Word file has no text in it. Try a PDF or photos of the pages.";
  }
  if (error.message === "size") return "Files can be up to 10 MB.";
  return "That file could not be read. It may be damaged or protected by a password. Try saving it again, or send photos of the pages.";
}

/**
 * Reads the user's upload, ready for the AI: theirs, unused, recent, sent, and readable.
 * Throws UploadError if it cannot be used.
 */
export async function readUpload(userId: string, uploadId: string): Promise<Attachment> {
  if (!/^[0-9a-f-]{36}$/i.test(uploadId)) throw new UploadError("lost");
  const admin = createAdminClient();
  const { data: row } = await admin
    .from("uploads")
    .select("path, name, kind")
    .eq("id", uploadId)
    .eq("user_id", userId)
    .is("message_id", null)
    .gt("created_at", new Date(Date.now() - LIFETIME_MS).toISOString())
    .maybeSingle();
  if (!row) throw new UploadError("lost");
  const download = await admin.storage.from(BUCKET).download(row.path);
  if (download.error) throw new UploadError("lost");
  const bytes = new Uint8Array(await download.data.arrayBuffer());
  if (bytes.length > MAX_UPLOAD_BYTES) throw new UploadError("size");
  return toAttachment(row.kind as AttachmentKind, row.name, bytes);
}

/**
 * Run before the question is saved, so a question is never saved with a file that cannot be
 * used. Returns a message for the learner, or null if the file is fine.
 */
export async function checkUpload(userId: string, uploadId: string): Promise<string | null> {
  try {
    await readUpload(userId, uploadId);
    return null;
  } catch (error) {
    if (error instanceof UploadError) return uploadErrorMessage(error);
    throw error;
  }
}

/** Links an upload to the user's question. False if either is not theirs or is used. */
export async function attachUpload(
  userId: string,
  uploadId: string,
  messageId: number,
): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("attach_upload", {
    p_user_id: userId,
    p_upload_id: uploadId,
    p_message_id: messageId,
  });
  if (error) console.error("Could not attach the upload:", error.message);
  return data === true;
}

/**
 * Reads the file attached to a question, ready for the AI. Returns null if it is gone, and
 * throws UploadError if it cannot be used. The message must already be known to be the user's.
 */
export async function readAttachment(messageId: number): Promise<Attachment | null> {
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from("uploads")
    .select("path, name, kind")
    .eq("message_id", messageId)
    .maybeSingle();
  if (error) throw new Error("Could not find the upload", { cause: error });
  if (!row) return null;

  const download = await admin.storage.from(BUCKET).download(row.path);
  if (download.error) {
    // Never sent, or already removed.
    console.warn("Upload not found:", download.error.message);
    return null;
  }
  const bytes = new Uint8Array(await download.data.arrayBuffer());
  if (bytes.length > MAX_UPLOAD_BYTES) throw new UploadError("size");
  return toAttachment(row.kind as AttachmentKind, row.name, bytes);
}

/** Deletes the file attached to a question, once its answer is saved. */
export async function discardAttachment(messageId: number): Promise<void> {
  const admin = createAdminClient();
  const { data } = await admin.from("uploads").select("id, path").eq("message_id", messageId);
  await removeRows(data ?? []);
}

/** Deletes a file that a quiz or flashcards were made from. */
export async function discardUpload(userId: string, uploadId: string): Promise<void> {
  const { data } = await createAdminClient()
    .from("uploads")
    .select("id, path")
    .eq("id", uploadId)
    .eq("user_id", userId);
  await removeRows(data ?? []);
}

/** Deletes all of a user's files. Run before the account is deleted. */
export async function deleteUserUploads(userId: string): Promise<void> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("uploads").select("id, path").eq("user_id", userId);
  if (error) throw new Error("Could not list uploads", { cause: error });
  await removeRows(data);
  // Files sent without a row, for example if recording one failed halfway.
  const { data: left } = await admin.storage.from(BUCKET).list(userId, { limit: 1000 });
  if (left?.length) {
    const removed = await admin.storage
      .from(BUCKET)
      .remove(left.map(({ name }) => `${userId}/${name}`));
    if (removed.error) throw new Error("Could not delete files", { cause: removed.error });
  }
}

/**
 * Removes uploads older than an hour: never asked about, whose answer failed, or left after a
 * hint. Run after every new upload and answer.
 */
export async function removeExpired() {
  const admin = createAdminClient();
  const before = new Date(Date.now() - LIFETIME_MS).toISOString();
  const { data, error } = await admin
    .from("uploads")
    .select("id, path")
    .lt("created_at", before)
    .limit(100);
  if (error) console.error("Could not list old uploads:", error.message);
  else await removeRows(data).catch((cause) => console.error(cause));
}

async function removeRows(rows: { id: string; path: string }[]) {
  if (rows.length === 0) return;
  const admin = createAdminClient();
  const removed = await admin.storage.from(BUCKET).remove(rows.map(({ path }) => path));
  if (removed.error) throw new Error("Could not delete files", { cause: removed.error });
  const { error } = await admin
    .from("uploads")
    .delete()
    .in(
      "id",
      rows.map(({ id }) => id),
    );
  if (error) throw new Error("Could not delete upload rows", { cause: error });
}

/** Checks the file's real type from its first bytes, whatever its name says. Exported for tests. */
export async function toAttachment(
  kind: AttachmentKind,
  name: string,
  bytes: Uint8Array,
): Promise<Attachment> {
  const starts = (...values: number[]) => values.every((value, index) => bytes[index] === value);
  const ascii = (from: number, text: string) =>
    [...text].every((char, index) => bytes[from + index] === char.charCodeAt(0));

  if (kind === "image") {
    const mimeType = starts(0xff, 0xd8, 0xff)
      ? "image/jpeg"
      : starts(0x89, 0x50, 0x4e, 0x47)
        ? "image/png"
        : ascii(0, "RIFF") && ascii(8, "WEBP")
          ? "image/webp"
          : null;
    if (!mimeType) throw new UploadError("unreadable");
    return { kind, name, mimeType, data: Buffer.from(bytes).toString("base64") };
  }

  if (kind === "pdf") {
    if (!ascii(0, "%PDF-")) throw new UploadError("unreadable");
    let pdf: PDFDocument;
    let pages: number;
    try {
      pdf = await PDFDocument.load(bytes, { updateMetadata: false });
      pages = pdf.getPageCount();
    } catch {
      // Damaged or password-protected.
      throw new UploadError("unreadable");
    }
    if (pages === 0) throw new UploadError("unreadable");
    if (pages <= MAX_PDF_PAGES) {
      return { kind, name, data: Buffer.from(bytes).toString("base64"), pagesLeftOut: 0 };
    }
    // Long PDFs: only the first pages are read, to keep each answer's cost predictable.
    let trimmed: Uint8Array;
    try {
      const first = await PDFDocument.create();
      const copied = await first.copyPages(
        pdf,
        Array.from({ length: MAX_PDF_PAGES }, (_, index) => index),
      );
      for (const page of copied) first.addPage(page);
      trimmed = await first.save();
    } catch {
      throw new UploadError("unreadable");
    }
    return {
      kind,
      name,
      data: Buffer.from(trimmed).toString("base64"),
      pagesLeftOut: pages - MAX_PDF_PAGES,
    };
  }

  // Word (.docx) files are ZIP archives. Neither AI provider reads them, so send the text.
  if (!starts(0x50, 0x4b, 0x03, 0x04)) throw new UploadError("unreadable");
  let text: string;
  try {
    ({ value: text } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) }));
  } catch {
    throw new UploadError("unreadable");
  }
  text = text.replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new UploadError("empty");
  return { kind, name, text: text.slice(0, MAX_WORD_TEXT) };
}
