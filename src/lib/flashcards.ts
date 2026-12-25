import { isObject, plainLetters, readText, shortText } from "@/lib/quiz";

// The rules of flashcards, shared by the browser and the server.

export const MAX_FRONT_LENGTH = 500;
export const MAX_BACK_LENGTH = 1_000;
const MAX_TOPIC_LENGTH = 80;
const MIN_CARDS = 3;
const MAX_CARDS = 12;

export type CardText = { front: string; back: string };

/** Checks a card typed by the learner. */
export function checkCard(front: unknown, back: unknown): CardText | { error: string } {
  const card = {
    front: typeof front === "string" ? front.trim() : "",
    back: typeof back === "string" ? back.trim() : "",
  };
  if (!card.front || !card.back) return { error: "Fill in both sides of the card." };
  if (card.front.length > MAX_FRONT_LENGTH || card.back.length > MAX_BACK_LENGTH) {
    return { error: "That is too long for a card. Please shorten it." };
  }
  return card;
}

/** Reads the AI's cards. Bad or repeated ones are left out; null if too few are left. */
export function readAiCards(value: unknown): { topic: string; cards: CardText[] } | null {
  if (!isObject(value) || !Array.isArray(value.cards)) return null;
  const topic = readText(plainLetters(value.topic), MAX_TOPIC_LENGTH);
  const seen = new Set<string>();
  const cards = value.cards.flatMap((item: unknown) => {
    if (!isObject(item)) return [];
    const front = readText(shortText(item.front), MAX_FRONT_LENGTH);
    const back = readText(shortText(item.back), MAX_BACK_LENGTH);
    if (!front || !back || seen.has(front.toLowerCase())) return [];
    seen.add(front.toLowerCase());
    return [{ front, back }];
  });
  return topic && cards.length >= MIN_CARDS ? { topic, cards: cards.slice(0, MAX_CARDS) } : null;
}

export const RATINGS = [
  { id: "again", label: "Again" },
  { id: "hard", label: "Hard" },
  { id: "good", label: "Good" },
  { id: "easy", label: "Easy" },
] as const;
export type Rating = (typeof RATINGS)[number]["id"];

export function findRating(id: unknown) {
  return RATINGS.find((rating) => rating.id === id);
}

/** Days until the next review, and how fast that grows. */
export type Schedule = { intervalDays: number; ease: number };

const MIN_EASE = 1.3;
const MAX_EASE = 3;
const MAX_INTERVAL = 365;

/**
 * Chooses the next review with the SM-2 method, simplified. "Again" keeps the card for today;
 * every better rating waits longer than the one before it.
 */
export function nextReview({ intervalDays, ease }: Schedule, rating: Rating): Schedule {
  const change = { again: -0.2, hard: -0.15, good: 0, easy: 0.15 }[rating];
  const nextEase = Math.min(MAX_EASE, Math.max(MIN_EASE, Math.round((ease + change) * 100) / 100));
  if (rating === "again") return { intervalDays: 0, ease: nextEase };

  const isNew = intervalDays === 0;
  const hard = isNew ? 1 : Math.round(intervalDays * 1.2);
  const good = isNew ? 2 : Math.max(hard + 1, Math.round(intervalDays * ease));
  const easy = isNew ? 4 : Math.max(good + 1, Math.round(intervalDays * ease * 1.3));
  return { intervalDays: Math.min(MAX_INTERVAL, { hard, good, easy }[rating]), ease: nextEase };
}

/** "today", "1 day", "3 weeks": short enough for a small button. */
export function waitLabel(days: number): string {
  const count = (amount: number, unit: string) => `${amount} ${unit}${amount === 1 ? "" : "s"}`;
  if (days === 0) return "today";
  if (days < 14) return count(days, "day");
  if (days < 60) return count(Math.round(days / 7), "week");
  if (days < 360) return count(Math.round(days / 30), "month");
  return "1 year";
}

export type ReviewCard = CardText & Schedule & { id: number; reviews: number };

/** The middle of a UTC day, so that LocalDate shows the same date in almost every time zone. */
export const noon = (day: string) => `${day}T12:00:00Z`;
