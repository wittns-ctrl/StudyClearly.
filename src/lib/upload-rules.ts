// Upload rules shared by the browser and the server. The server checks everything again.

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_PAGES = 20;
/** Photos are shrunk in the browser to this many pixels on the longest side. */
export const MAX_IMAGE_SIDE = 1600;
/** Used when a file is sent without a question. */
export const DEFAULT_FILE_QUESTION = "Explain this.";
/** What the Summary button asks, followed by the file's name. summaryPrompt goes with it. */
export const SUMMARY_QUESTION = "Summary of";

export type AttachmentKind = "image" | "pdf" | "word";

export const UPLOAD_TYPES: Record<string, AttachmentKind> = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "word",
};

/** For the file picker. Phones offer the camera for image/*. */
export const UPLOAD_ACCEPT = `image/*,.pdf,application/pdf,.docx,${Object.keys(UPLOAD_TYPES).at(-1)}`;

export const UPLOAD_HELP = "Photo, PDF or Word file (.docx), up to 10 MB.";

export function attachmentKind(type: string): AttachmentKind | undefined {
  return Object.hasOwn(UPLOAD_TYPES, type) ? UPLOAD_TYPES[type] : undefined;
}

/** A file name safe to store and show: no folders or control characters, at most 200 characters. */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (clean || "file").slice(0, 200);
}
