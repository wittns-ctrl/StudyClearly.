// The rules of the progress map, shared by the browser and the server. How a topic's level is
// worked out is in the database: see topic_progress() in 20270104090000_progress.sql.

export type TopicLevel = "new" | "learning" | "strong";

export type TopicProgress = {
  id: number;
  name: string;
  category: string;
  level: TopicLevel;
  /** The latest results of its quizzes and mock exam, from 0 to 100. Null if none was taken. */
  quizScore: number | null;
  cards: number;
  cardsKnown: number;
  cardsDue: number;
  /** Different days with good results. Strong needs two. */
  goodDays: number;
  /** A UTC day, such as "2027-01-04". */
  lastStudied: string | null;
  /** The quiz to take next: one never taken, or else the weakest. */
  quizId: string | null;
  quizTakenOn: string | null;
};

/** Points a day. One for each question asked, card reviewed and quiz question answered. */
export const DAILY_GOALS = [5, 10, 20, 30] as const;
export const DEFAULT_GOAL = 10;

export type NextStep =
  | { kind: "review"; cards: number }
  | { kind: "quiz"; topicId: number; topic: string; quizId: string; again: boolean }
  | { kind: "ask" };

/**
 * One thing to do next: cards that are due, then the weakest topic that was not quizzed today,
 * then a quiz that was never taken, then something new.
 */
export function nextStep(topics: TopicProgress[], today: string): NextStep {
  const cards = topics.reduce((sum, topic) => sum + topic.cardsDue, 0);
  if (cards > 0) return { kind: "review", cards };
  const byWeakness = (a: TopicProgress, b: TopicProgress) =>
    (a.quizScore ?? 100) - (b.quizScore ?? 100) ||
    (a.lastStudied ?? "").localeCompare(b.lastStudied ?? "") ||
    a.id - b.id;
  const ready = topics.filter(
    ({ quizId, quizTakenOn, level }) => quizId && quizTakenOn !== today && level !== "strong",
  );
  const pick =
    ready.filter(({ level }) => level === "learning").sort(byWeakness)[0] ??
    ready.sort(byWeakness)[0];
  if (!pick) return { kind: "ask" };
  return {
    kind: "quiz",
    topicId: pick.id,
    topic: pick.name,
    quizId: pick.quizId!,
    again: pick.quizTakenOn !== null,
  };
}

/** What would move a topic up, in one kind sentence. */
export function levelHint(topic: TopicProgress): string {
  const { level, goodDays, quizScore, cards, cardsKnown } = topic;
  if (level === "strong") return "You know this well. A short review now and then keeps it fresh.";
  if (level === "new") {
    return topic.quizId
      ? "Take the quiz to see how much you know."
      : "Review the cards to get started.";
  }
  if (quizScore === null) {
    return `You know ${cardsKnown} of ${cards} cards so far. Keep reviewing them when they come back.`;
  }
  if (quizScore < 80) {
    return topic.quizId
      ? "Get 80% or more in the quiz to move up."
      : "Ask Sage about it and take the quiz to move up.";
  }
  if (goodDays < 2) return "Going well. Do well on one more day to reach Strong.";
  return "Some cards need another look. Review them to reach Strong.";
}

export type StudyDay = { day: string; points: number };

const DAY_MS = 24 * 60 * 60 * 1000;
export const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);
export const addDays = (day: string, days: number) => utcDay(Date.parse(day) + days * DAY_MS);

/**
 * How many days in a row were studied. One day off in between does not break it, and today only
 * counts once something is done. 0 when there is no streak now.
 */
export function streakLength(history: StudyDay[], today: string): number {
  const studied = new Set(history.map(({ day }) => day));
  let length = 0;
  let missed = 0;
  let day = today;
  if (!studied.has(today)) day = addDays(today, -1);
  while (missed < 2) {
    if (studied.has(day)) {
      length += 1;
      missed = 0;
    } else {
      missed += 1;
    }
    day = addDays(day, -1);
  }
  return length;
}

/** The last 7 days, ending today. */
export function lastWeek(history: StudyDay[], today: string): StudyDay[] {
  const points = new Map(history.map((entry) => [entry.day, entry.points]));
  return Array.from({ length: 7 }, (_, index) => {
    const day = addDays(today, index - 6);
    return { day, points: points.get(day) ?? 0 };
  });
}
