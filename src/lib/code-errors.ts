// "Explain my error" from the code canvas. Used in the browser and on the server.

export const CANVAS_LANGUAGES = [
  { id: "python", label: "Python", tags: ["python", "py", "python3"] },
  { id: "javascript", label: "JavaScript", tags: ["javascript", "js", "node"] },
  { id: "html", label: "HTML/CSS", tags: ["html", "css", "htm"] },
] as const;

export type CanvasLanguage = (typeof CANVAS_LANGUAGES)[number]["id"];

export const MAX_CODE_LENGTH = 8_000;
export const MAX_ERROR_LENGTH = 2_000;
export const CODE_ERROR_HEADING = "Explain my error";

/** The canvas language for a code block's tag, such as "py", or undefined if it cannot run. */
export function canvasLanguage(tag: string | undefined): CanvasLanguage | undefined {
  const name = tag?.toLowerCase();
  return CANVAS_LANGUAGES.find(({ tags }) => (tags as readonly string[]).includes(name ?? ""))?.id;
}

export type CodeError = { language: CanvasLanguage; code: string; error: string };

/** Checks a request from the canvas. Returns the message to save, or an error for the learner. */
export function formatCodeError(input: unknown): { content: string } | { error: string } {
  const { language, code, error } = (input ?? {}) as Record<string, unknown>;
  if (!CANVAS_LANGUAGES.some(({ id }) => id === language)) {
    return { error: "This kind of code cannot be explained." };
  }
  if (typeof code !== "string" || !code.trim() || typeof error !== "string" || !error.trim()) {
    return { error: "There is no error to explain." };
  }
  if (code.length > MAX_CODE_LENGTH) {
    return { error: "This code is too long to send. Shorten it and run it again." };
  }
  const message = error.trim().slice(-MAX_ERROR_LENGTH);
  return {
    content: [
      CODE_ERROR_HEADING,
      fence(code.replace(/\s+$/, ""), language as string),
      fence(message, "text"),
    ].join("\n\n"),
  };
}

/** A request saved by formatCodeError, as the server receives it again. */
export function isCodeError(content: string): boolean {
  return (
    content.startsWith(`${CODE_ERROR_HEADING}\n\n`) &&
    content.length <= CODE_ERROR_HEADING.length + MAX_CODE_LENGTH + MAX_ERROR_LENGTH + 100
  );
}

/** A Markdown code block that the code cannot end early. */
function fence(text: string, tag: string) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const ticks = "`".repeat(longest + 1);
  return `${ticks}${tag}\n${text}\n${ticks}`;
}
