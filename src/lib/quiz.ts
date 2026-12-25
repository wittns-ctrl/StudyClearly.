// The rules of a quiz, shared by the browser and the server. The AI's output is untrusted, and so
// is a quiz sent back by a guest's browser: both go through readQuestions.

export type QuizQuestion =
  | {
      type: "choice";
      question: string;
      choices: string[];
      /** Which choice is right, counted from 0. */
      answer: number;
      explanation: string;
    }
  | {
      type: "short";
      question: string;
      answer: string;
      /** Other wordings that are right, too. */
      accept: string[];
      explanation: string;
    };

export type Quiz = {
  /** Null for guests, whose quizzes are not saved. */
  id: string | null;
  topic: string;
  questions: QuizQuestion[];
};

/** What the learner answered: a choice's number, or words. Null when skipped. */
export type QuizAnswer = number | string | null;
/** Correct is null when a short answer could not be marked. It is then left out of the score. */
export type QuizMark = { correct: boolean | null; note: string };

export const QUIZ_LENGTH = 5;
export const CHOICE_COUNT = 4;
export const MAX_SHORT_ANSWER_LENGTH = 300;
const MAX_TEXT = 1_500;
const MAX_TOPIC = 80;
const MAX_ACCEPTED = 8;

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function readText(value: unknown, max = MAX_TEXT): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return text && text.length <= max ? text : null;
}

/** Reads a stored or returned quiz. Null if anything in it is wrong. */
export function readQuestions(value: unknown): QuizQuestion[] | null {
  if (!Array.isArray(value) || value.length !== QUIZ_LENGTH) return null;
  const questions = value.map(readQuestion);
  return questions.every((question) => question !== null) ? questions : null;
}

export function readQuestion(value: unknown): QuizQuestion | null {
  if (!isObject(value)) return null;
  const question = readText(value.question);
  const explanation = readText(value.explanation);
  if (!question || !explanation) return null;

  if (value.type === "choice") {
    if (!Array.isArray(value.choices) || value.choices.length !== CHOICE_COUNT) return null;
    const choices = value.choices.map((choice) => readText(choice));
    if (!choices.every((choice) => choice !== null)) return null;
    // Capitals can be the point of a question, so only exact repeats are refused.
    if (new Set(choices).size !== CHOICE_COUNT) return null;
    const { answer } = value;
    if (typeof answer !== "number" || !Number.isInteger(answer) || !choices[answer]) return null;
    return { type: "choice", question, choices, answer, explanation };
  }
  if (value.type === "short") {
    const answer = readText(value.answer);
    if (!answer) return null;
    const accept = (Array.isArray(value.accept) ? value.accept : [])
      .map((other) => readText(other, MAX_SHORT_ANSWER_LENGTH))
      .filter((other) => other !== null)
      .slice(0, MAX_ACCEPTED);
    return { type: "short", question, answer, accept, explanation };
  }
  return null;
}

/**
 * Reads the AI's quiz, where the answer to a choice question is written out in full, because
 * models miscount. The choices are shuffled, because models favour some places.
 */
export function readAiQuiz(
  value: unknown,
  random: () => number = Math.random,
): Omit<Quiz, "id"> | null {
  if (!isObject(value) || !Array.isArray(value.questions)) return null;
  const topic = readText(plainLetters(value.topic), MAX_TOPIC);
  if (!topic) return null;
  const questions = readQuestions(value.questions.map((item) => readAiQuestion(item, random)));
  // Both kinds of question, as promised.
  const kinds = new Set(questions?.map(({ type }) => type));
  return questions && kinds.size === 2 ? { topic, questions } : null;
}

/** One question as the AI writes it; see readAiQuiz. */
export function readAiQuestion(
  item: unknown,
  random: () => number = Math.random,
): QuizQuestion | null {
  if (!isObject(item)) return null;
  const list = (texts: unknown) => (Array.isArray(texts) ? texts.map(shortText) : []);
  const cleaned = {
    ...item,
    question: plainLetters(item.question),
    explanation: plainLetters(item.explanation),
    answer: shortText(item.answer),
    accept: list(item.accept),
  };
  if (item.type !== "choice") return readQuestion(cleaned);
  const choices = shuffle(list(item.choices), random);
  return readQuestion({ ...cleaned, choices, answer: choices.indexOf(cleaned.answer) });
}

const MARKS: Record<string, string> = {
  grave: "\u0300",
  acute: "\u0301",
  circ: "\u0302",
  tilde: "\u0303",
  uml: "\u0308",
  ring: "\u030a",
  cedil: "\u0327",
};
const QUOTES: Record<string, string> = { quot: '"', apos: "'", "#39": "'", rsquo: "’", nbsp: " " };

/** Models sometimes write é as &eacute;. Code is left alone, because it may be about HTML. */
export function plainLetters(text: unknown): unknown {
  if (typeof text !== "string" || text.includes("`")) return text;
  return text
    .replace(/&([a-z])(grave|acute|circ|tilde|uml|ring|cedil);/gi, (_, letter, mark) =>
      `${letter}${MARKS[mark.toLowerCase()]}`.normalize("NFC"),
    )
    .replace(/&(quot|apos|#39|rsquo|nbsp);/g, (_, name) => QUOTES[name]);
}

/** A choice or an answer. Models often leave out the marks when it is only a formula or a tag. */
export function shortText(value: unknown): unknown {
  if (typeof value === "string" && /^(<[^<>`]+>|&#?\w+;)$/.test(value.trim())) {
    return `\`${value.trim()}\``;
  }
  const text = plainLetters(value);
  if (typeof text !== "string") return text;
  const formula = text.trim();
  const isMarked = /[$`]|\\\(|\\\[/.test(formula);
  const hasWords = /[a-z]{4}/i.test(formula.replace(/\\[a-z]+/gi, ""));
  const isFormula = /\\[a-z]+|\^/i.test(formula);
  return isFormula && !isMarked && !hasWords ? `$${formula}$` : formula;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    [result[last], result[other]] = [result[other], result[last]];
  }
  return result;
}

/** Checks the answers sent by the browser. Null if they do not fit the questions. */
export function readAnswers(value: unknown, questions: QuizQuestion[]): QuizAnswer[] | null {
  if (!Array.isArray(value) || value.length !== questions.length) return null;
  const fits = value.every((answer, index) =>
    answer === null
      ? true
      : questions[index].type === "choice"
        ? Number.isInteger(answer) && answer >= 0 && answer < CHOICE_COUNT
        : typeof answer === "string" &&
          answer.trim() !== "" &&
          answer.length <= MAX_SHORT_ANSWER_LENGTH,
  );
  return fits ? value : null;
}

/** Marks an answer without the AI. Null when a short answer needs reading. */
export function markLocally(question: QuizQuestion, answer: QuizAnswer): boolean | null {
  if (answer === null) return false;
  if (question.type === "choice") return answer === question.answer;
  const given = plain(String(answer));
  return given !== "" &&
    [question.answer, ...question.accept].some((right) => plain(right) === given)
    ? true
    : null;
}

/** Ignores capitals, spaces, the marks around formulas and code, and a final full stop. */
function plain(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[$`\s]+/g, " ")
    .trim()
    .replace(/[.!]+$/, "");
}

/** The right answer in words, to show the learner. */
export function rightAnswer(question: QuizQuestion): string {
  return question.type === "choice" ? question.choices[question.answer] : question.answer;
}

/** The learner's answer in words. */
export function givenAnswer(question: QuizQuestion, answer: QuizAnswer): string | null {
  if (answer === null) return null;
  return question.type === "choice" ? question.choices[Number(answer)] : String(answer);
}

/** The score, leaving out answers that could not be marked. */
export function scoreOf(marks: Pick<QuizMark, "correct">[]) {
  return {
    score: marks.filter(({ correct }) => correct === true).length,
    total: marks.filter(({ correct }) => correct !== null).length,
  };
}

/** What the mark's sign says, for screen readers. */
export const markLabel = (correct: boolean | null) =>
  correct ? "Right." : correct === null ? "Not marked." : "Not right yet.";

/** Kind at every score. */
export function scoreMessage(score: number, total: number): string {
  if (score === total) return "Excellent! You know this well.";
  if (score >= total * 0.6) return "Good work. You are nearly there.";
  if (score > 0) return "Good start. Look at the answers below, then try again.";
  return "This one is hard. Look at the answers below, then try again.";
}

// LaTeX commands that begin like a JSON escape: \frac would arrive as a form feed and "rac".
const LATEX_AFTER_ESCAPE =
  /(?<!\\)((?:\\\\)*)\\(?=(?:bar|because|begin|beta|bf|big|bigg|binom|bmod|bot|boxed|bullet|fbox|forall|frac|nabla|natural|ne|neg|neq|ngeq|nleq|nmid|not|notin|nu|rangle|rceil|rfloor|rho|right|rightarrow|rightleftharpoons|rm|tan|tanh|tau|text|textbf|textit|tfrac|therefore|theta|tilde|times|to|top|triangle|underbrace|underline|uparrow|upsilon|[bfrt][a-zA-Z]*(?=\{))(?![a-zA-Z]))/g;

/**
 * Reads JSON written by a model. Models often forget to double the backslashes of LaTeX, so those
 * are repaired first. Null if it is not JSON.
 */
export function parseAiJson(raw: string): unknown {
  const text = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const repaired = text
    .replace(LATEX_AFTER_ESCAPE, "$1\\\\")
    // A backslash before anything that JSON has no escape for, such as \sqrt or \(.
    .replace(/(?<!\\)((?:\\\\)*)\\(?!["\\/bfnrt]|u[0-9a-fA-F]{4})/g, "$1\\\\");
  try {
    return JSON.parse(repaired);
  } catch {
    return null;
  }
}

/** The AI found nothing to learn from in a file; see fileStudyPrompt. */
export const saysUnusable = (value: unknown) => isObject(value) && value.usable === false;
