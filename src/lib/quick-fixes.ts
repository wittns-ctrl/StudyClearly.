import { SUMMARY_QUESTION } from "@/lib/upload-rules";

// The ids are stored with answers and checked by the database.
export const QUICK_FIXES = [
  { id: "simpler", label: "Simpler" },
  { id: "shorter", label: "Shorter" },
  { id: "more_detail", label: "More detail" },
  { id: "example", label: "Give an example" },
] as const;

/** What a learner can ask for after a hint. They are counted as quick fixes. */
export const HINT_STEPS = [
  { id: "next_hint", label: "Another hint" },
  { id: "full_answer", label: "Show the answer" },
] as const;

/** After these, only the answer is left. The database allows no higher number. */
export const MAX_HINTS = 3;

export type HintStepId = (typeof HINT_STEPS)[number]["id"];
export type QuickFixId = (typeof QUICK_FIXES)[number]["id"] | HintStepId;

export function findQuickFix(id: unknown) {
  return [...QUICK_FIXES, ...HINT_STEPS].find((fix) => fix.id === id);
}

export const isHintStep = (id: QuickFixId | null): id is HintStepId =>
  HINT_STEPS.some((step) => step.id === id);

/** Written above an answer: "Simpler", "Hint 2" or "The answer". */
export function answerLabel(quickFix: string | null, hint?: number | null): string | null {
  if (hint) return `Hint ${hint}`;
  if (quickFix === "full_answer") return "The answer";
  return findQuickFix(quickFix)?.label ?? null;
}

type Source = {
  /** Set if this is a hint. */
  hint?: number | null;
  links: string[];
};

/** Whether an answer can be followed by this. Refusals have no links, and nothing to rewrite. */
export function canFollow(quickFix: QuickFixId, { hint, links }: Source): boolean {
  if (!isHintStep(quickFix)) return !hint && links.length > 0;
  return Boolean(hint) && (quickFix === "full_answer" || hint! < MAX_HINTS);
}

/** The number of the hint to write next, or null to write an answer. */
export function hintToWrite(
  hintsFirst: boolean,
  quickFix: QuickFixId | null,
  /** The question to answer, or the hint that is followed. */
  source: { content: string; kind?: string | null; hint?: number | null },
): number | null {
  if (quickFix) return quickFix === "next_hint" ? (source.hint ?? 0) + 1 : null;
  // "Explain my error" and Summary ask for exactly that, so there is nothing to work out.
  const isDirect = source.kind === "code_error" || source.content.startsWith(SUMMARY_QUESTION);
  return hintsFirst && !isDirect ? 1 : null;
}

type Linked = {
  id: number;
  role: "user" | "assistant";
  sourceId: number | null;
  hint?: number | null;
};

/**
 * The conversation up to a message, which comes last. For a hint, that is its question with
 * the hints before it, and not what was asked in between: the learner may have gone back.
 */
export function historyUpTo<T extends Linked>(messages: T[], id: number): T[] {
  const index = messages.findIndex((message) => message.id === id);
  const upTo = messages.slice(0, index + 1);
  const chain = upTo.slice(-1);
  while (chain[0]?.hint) {
    const before = upTo.find((message) => message.id === chain[0].sourceId);
    if (!before) return upTo;
    chain.unshift(before);
  }
  return chain.length > 1 ? [...upTo.slice(0, upTo.indexOf(chain[0])), ...chain] : upTo;
}
