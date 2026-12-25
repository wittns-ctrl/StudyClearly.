import { isObject, readText } from "@/lib/quiz";

// The rules for the essay coach, shared by the browser and the server. The learner writes every
// word: the coach asks, puts the learner's ideas in order, and says what to look at.

export const ESSAY_KINDS = [
  { id: "essay", label: "Essay" },
  { id: "letter", label: "Letter" },
  { id: "report", label: "Report" },
  { id: "story", label: "Story" },
  { id: "other", label: "Something else" },
] as const;
export type EssayKind = (typeof ESSAY_KINDS)[number]["id"];

export const findKind = (id: unknown) => ESSAY_KINDS.find((kind) => kind.id === id);

export const MAX_ESSAYS = 100;
export const MAX_TASK_LENGTH = 1_000;
/** About 1,500 to 2,000 words. */
export const MAX_DRAFT_LENGTH = 12_000;
export const MAX_IDEA_LENGTH = 600;
const PLAN_QUESTIONS = { min: 3, max: 5 };
const MAX_IDEAS = 20;
/** Too little to say anything useful about. */
const MIN_DRAFT_LENGTH = 120;

/** What the learner writes. */
export type EssayText = {
  kind: EssayKind;
  /** The task, as the teacher gave it. */
  question: string;
  draft: string;
  /** Answers to the coach's questions, in the same order. */
  answers: string[];
};

export function readEssay(value: Record<string, unknown>): EssayText | null {
  const { question, draft, answers } = value;
  const kind = findKind(value.kind)?.id;
  if (!kind || typeof question !== "string" || typeof draft !== "string") return null;
  if (!Array.isArray(answers) || answers.length > PLAN_QUESTIONS.max) return null;
  if (draft.length > MAX_DRAFT_LENGTH || question.length > MAX_TASK_LENGTH) return null;
  if (!answers.every((each) => typeof each === "string" && each.length <= MAX_IDEA_LENGTH)) {
    return null;
  }
  const clean = (text: string) => text.replace(/\0/g, "");
  const task = clean(question).trim();
  return task ? { kind, question: task, draft: clean(draft), answers: answers.map(clean) } : null;
}

export const canGetFeedback = (draft: string) => draft.trim().length >= MIN_DRAFT_LENGTH;

/** The learner's ideas: every line of their answers. */
export function ideasFrom(answers: string[]): string[] {
  return answers
    .flatMap((answer) => answer.split("\n"))
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter(Boolean)
    .slice(0, MAX_IDEAS);
}

/** Works for languages without spaces between words, too. */
export function countWords(text: string): number {
  let words = 0;
  for (const { isWordLike } of new Intl.Segmenter(undefined, { granularity: "word" }).segment(
    text,
  )) {
    if (isWordLike) words += 1;
  }
  return words;
}

/** One part of the plan, with the learner's own ideas and something to think about. */
export type EssayPart = { name: string; ideas: string[]; tip: string };

export type EssayPoint = {
  /** The learner's own words that it is about. Null if it is about the whole text. */
  quote: string | null;
  title: string;
  why: string;
  /** Leads the learner to their own improvement. */
  ask: string;
  /** Shows the idea on another subject. */
  example: string | null;
};

export type EssayFeedback = {
  /** What got better since the last draft. */
  better: string[];
  strengths: { quote: string | null; note: string }[];
  /** The most important things to improve, the first one first. */
  points: EssayPoint[];
  /** Spelling and grammar: where, and the rule. */
  language: { quote: string; rule: string }[];
};

const MAX_REMARK = 400;
const MAX_NAME = 80;
const MAX_POINTS = 3;
const MAX_STRENGTHS = 2;
const MAX_LANGUAGE = 5;
const MAX_PARTS = 8;

/** Null if the reply cannot be used. */
export function readAiPlan(value: unknown): string[] | null {
  if (!isObject(value) || !Array.isArray(value.questions)) return null;
  const questions = value.questions.map((each) => readText(each, MAX_REMARK));
  if (!questions.every((each) => each !== null)) return null;
  return questions.length >= PLAN_QUESTIONS.min ? questions.slice(0, PLAN_QUESTIONS.max) : null;
}

/**
 * The AI only gives the numbers of the ideas, so the plan can hold nothing but the learner's own
 * words. Ideas it left out come at the end.
 */
export function readAiOrder(value: unknown, ideas: string[]): EssayPart[] | null {
  if (!isObject(value) || !Array.isArray(value.parts)) return null;
  const left = new Set(ideas.keys());
  const parts: EssayPart[] = [];
  for (const part of value.parts.slice(0, MAX_PARTS)) {
    const name = isObject(part) ? readText(part.name, MAX_NAME) : null;
    const tip = isObject(part) ? readText(part.tip, MAX_REMARK) : null;
    if (!isObject(part) || !name || !tip || !Array.isArray(part.ideas)) return null;
    // Each idea has one place.
    const own = part.ideas.map((number) => Number(number) - 1).filter((at) => left.delete(at));
    parts.push({ name, tip, ideas: own.map((at) => ideas[at]) });
  }
  if (parts.length < 2) return null;
  if (left.size > 0) {
    parts.push({
      name: "Not in the plan yet",
      ideas: [...left].map((at) => ideas[at]),
      tip: "Do you still need these ideas? If you do, where do they fit best?",
    });
  }
  return parts;
}

const SAME: Record<string, string> = {
  "“": '"',
  "”": '"',
  "„": '"',
  "‘": "'",
  "’": "'",
  "\u00a0": " ",
};
const plain = (text: string) => text.replace(/[“”„‘’\u00a0]/g, (sign) => SAME[sign]).toLowerCase();

/** Where some words are in a draft, whatever the spaces, capitals and quotation marks. */
export function findQuote(draft: string, quote: string): { start: number; end: number } | null {
  const words = plain(quote)
    .replace(/^[\s."'…]+|[\s"'…]+$/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length === 0) return null;
  // toLowerCase can change the length of a few letters; then the place would be wrong.
  const text = plain(draft);
  if (text.length !== draft.length) {
    const start = draft.indexOf(quote.trim());
    return start === -1 ? null : { start, end: start + quote.trim().length };
  }
  const edge = (word: string, isStart: boolean) =>
    /[\p{L}\p{N}]/u.test(isStart ? word[0] : word.at(-1)!);
  const before = edge(words[0], true) ? "(?<![\\p{L}\\p{N}])" : "";
  const after = edge(words.at(-1)!, false) ? "(?![\\p{L}\\p{N}])" : "";
  const found = new RegExp(`${before}${words.join("\\s+")}${after}`, "u").exec(text);
  return found && { start: found.index, end: found.index + found[0].length };
}

/** How many words in a row an example may share with the draft before it counts as rewriting it. */
const SHARED_WORDS = 5;

function sharesWords(example: string, draft: string): boolean {
  const words = plain(example).match(/[\p{L}\p{N}']+/gu) ?? [];
  const text = ` ${(plain(draft).match(/[\p{L}\p{N}']+/gu) ?? []).join(" ")} `;
  return words.some(
    (_, at) =>
      at + SHARED_WORDS <= words.length &&
      text.includes(` ${words.slice(at, at + SHARED_WORDS).join(" ")} `),
  );
}

/** What the AI says when a text is not the learner's try at the task, such as "write it for me". */
export const NOT_A_DRAFT = "not a draft";

/**
 * Checks the AI's feedback. Quotes must really be in the draft, and an example that rewrites the
 * draft is dropped. Null if what is left is of no use.
 */
export function readAiFeedback(
  value: unknown,
  draft: string,
): EssayFeedback | typeof NOT_A_DRAFT | null {
  if (!isObject(value)) return null;
  if (value.attempt === false) return NOT_A_DRAFT;
  /** The words as the learner wrote them. */
  const quoted = (quote: unknown) => {
    const place = typeof quote === "string" ? findQuote(draft, quote) : null;
    return place && draft.slice(place.start, place.end);
  };
  const list = (items: unknown) => (Array.isArray(items) ? items.filter(isObject) : []);

  const points = list(value.points).flatMap((point): EssayPoint[] => {
    const title = readText(point.title, MAX_NAME);
    const why = readText(point.why, MAX_REMARK);
    const ask = readText(point.ask, MAX_REMARK);
    const example = readText(point.example, MAX_REMARK);
    if (!title || !why || !ask) return [];
    return [
      {
        quote: quoted(point.quote),
        title,
        why,
        ask,
        example: example && !sharesWords(example, draft) ? example : null,
      },
    ];
  });
  if (points.length === 0) return null;
  return {
    better: (Array.isArray(value.better) ? value.better : [])
      .flatMap((each) => readText(each, MAX_REMARK) ?? [])
      .slice(0, MAX_POINTS),
    strengths: list(value.strengths)
      .flatMap((each) => {
        const note = readText(each.note, MAX_REMARK);
        return note ? [{ quote: quoted(each.quote), note }] : [];
      })
      .slice(0, MAX_STRENGTHS),
    points: points.slice(0, MAX_POINTS),
    language: list(value.language)
      .flatMap((each) => {
        const rule = readText(each.rule, MAX_REMARK);
        const quote = quoted(each.quote);
        return rule && quote ? [{ quote, rule }] : [];
      })
      .slice(0, MAX_LANGUAGE),
  };
}
