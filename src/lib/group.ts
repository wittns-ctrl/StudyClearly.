import type { CardText } from "@/lib/flashcards";
import { isObject, readQuestions, readText, rightAnswer, type QuizQuestion } from "@/lib/quiz";

// The rules of study groups, shared by the browser and the server. See also shared-text.ts.

export const MAX_MEMBERS = 8;
export const MAX_GROUPS = 10;
export const MAX_GROUP_NAME = 40;
export const MAX_GROUP_ITEMS = 100;
export const MAX_SHARED_CARDS = 30;
export const SHARES_PER_DAY = 20;
export const MAX_REPORT_DETAILS = 500;

/** There is no chat: these are all that members can say. The ids are stored. */
export const CHEERS = [
  { id: "thanks", label: "Thank you!" },
  { id: "great", label: "Well done!" },
  { id: "helped", label: "This helped me" },
] as const;
export const findCheer = (id: unknown) => CHEERS.find((cheer) => cheer.id === id);

/** Why something was reported. The ids are stored. */
export const REPORT_REASONS = [
  { id: "unkind", label: "Unkind or bullying" },
  { id: "unsafe", label: "Dangerous or frightening" },
  { id: "private", label: "Private information" },
  { id: "spam", label: "Not about studying" },
  { id: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["id"];
export const findReason = (id: unknown) => REPORT_REASONS.find((reason) => reason.id === id);

export const ITEM_KINDS = { quiz: "Quiz", cards: "Flashcards", note: "Note" } as const;
export type ItemKind = keyof typeof ITEM_KINDS;

/** A copy of something that a learner made. */
export type SharedItem =
  | { kind: "quiz"; content: { questions: QuizQuestion[] } }
  | { kind: "cards"; content: { cards: CardText[] } }
  | { kind: "note"; content: { text: string } };

/** Reads a stored item. Null if anything in it is wrong. */
export function readSharedItem(kind: unknown, content: unknown): SharedItem | null {
  if (!isObject(content)) return null;
  if (kind === "note") {
    return typeof content.text === "string" ? { kind, content: { text: content.text } } : null;
  }
  if (kind === "quiz") {
    const questions = readQuestions(content.questions);
    return questions && { kind, content: { questions } };
  }
  if (kind !== "cards" || !Array.isArray(content.cards)) return null;
  const cards = content.cards.flatMap((card: unknown) => {
    const front = isObject(card) && readText(card.front);
    const back = isObject(card) && readText(card.back);
    return front && back ? [{ front, back }] : [];
  });
  return cards.length > 0 ? { kind, content: { cards } } : null;
}

/** Every word of an item, for the safety check and for reports. */
export function itemText(title: string, item: SharedItem): string {
  const lines = [title];
  if (item.kind === "note") lines.push(item.content.text);
  if (item.kind === "cards") {
    for (const { front, back } of item.content.cards) lines.push(`${front}\n${back}`);
  }
  if (item.kind === "quiz") {
    for (const question of item.content.questions) {
      const { question: text, explanation } = question;
      const options =
        question.type === "choice" ? question.choices : [rightAnswer(question), ...question.accept];
      lines.push([text, ...options.map((option) => `- ${option}`), explanation].join("\n"));
    }
  }
  return lines.join("\n\n");
}

// Without letters and numbers that look alike.
export const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 8;

/** Accepts small letters, spaces and dashes. Null if it cannot be a code. */
export function readCode(value: unknown): string | null {
  const code = String(value ?? "")
    .toUpperCase()
    .replace(/[\s-]/g, "");
  return code.length === CODE_LENGTH && [...code].every((letter) => CODE_LETTERS.includes(letter))
    ? code
    : null;
}

export const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** What the AI says about a text that others would see. Undefined if the reply cannot be used. */
export function readSharedCheck(value: unknown): { problem: string | null } | null {
  if (!isObject(value)) return null;
  if (value.problem === "none") return { problem: null };
  const problem =
    typeof value.problem === "string" && Object.hasOwn(SHARED_PROBLEMS, value.problem)
      ? SHARED_PROBLEMS[value.problem as keyof typeof SHARED_PROBLEMS]
      : null;
  return problem ? { problem } : null;
}

const SHARED_PROBLEMS = {
  unkind: "This could hurt someone. Change it, and try again.",
  private:
    "This seems to hold private information about a real person. Take it out, and try again.",
  contact: "Groups are only for studying. Leave out ways to meet or to write to each other.",
  unsafe: "This cannot be shared in a study group.",
} as const;
