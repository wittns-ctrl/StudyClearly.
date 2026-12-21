export const MAX_QUESTION_LENGTH = 2000;

/** Checks a submitted question. The text is trimmed when it is valid. */
export function checkQuestion(input: unknown): { question: string } | { error: string } {
  const question = typeof input === "string" ? input.trim() : "";
  if (!question) return { error: "Type a question first." };
  if (question.length > MAX_QUESTION_LENGTH) {
    return { error: "That question is too long. Please shorten it." };
  }
  return { question };
}
