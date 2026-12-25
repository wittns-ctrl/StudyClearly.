import "server-only";
import { cache } from "react";
import { call, callRepeatable } from "@/lib/answers";
import type { CardText, Rating, ReviewCard, Schedule } from "@/lib/flashcards";
import { PLANS, type PlanId } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

// Saved flashcards. Row level security limits reading, editing and deleting to the user's own
// cards; the rest goes through database functions that need the secret key and check the owner.
// See 20270103090000_flashcards.sql. Days are UTC, like the daily limits.

export type Deck = {
  topicId: number;
  name: string;
  category: string;
  cards: number;
  due: number;
  /** The first day that a card is due. */
  nextDue: string;
};

/** The user's cards by topic, the most urgent first. */
export const listDecks = cache(async (): Promise<Deck[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("card_decks");
  if (error) throw new Error("Could not load flashcards", { cause: error });
  const rows: {
    topic_id: number;
    name: string;
    category: string;
    cards: number;
    due: number;
    next_due: string;
  }[] = data;
  return rows.map(({ topic_id, next_due, ...deck }) => ({
    ...deck,
    topicId: topic_id,
    nextDue: next_due,
  }));
});

type CardRow = CardText & { id: number; interval_days: number; ease: number; reviews: number };
const toCard = ({ interval_days, ...card }: CardRow): ReviewCard => ({
  ...card,
  intervalDays: interval_days,
});
const CARD_COLUMNS = "id, front, back, interval_days, ease, reviews";

/** Cards to review today, in one topic or all, those waiting longest first. */
export async function listDueCards(limit: number, topicId?: number): Promise<ReviewCard[]> {
  const supabase = await createClient();
  const due = supabase
    .from("flashcards")
    .select(CARD_COLUMNS)
    .lte("due_on", new Date().toISOString().slice(0, 10));
  const { data, error } = await (topicId === undefined ? due : due.eq("topic_id", topicId))
    .order("due_on")
    .order("id")
    .limit(limit);
  if (error) throw new Error("Could not load the cards to review", { cause: error });
  return data.map(toCard);
}

/** One topic with its newest cards, or null if it is not the user's. */
export async function getDeck(topicId: number, limit: number) {
  const supabase = await createClient();
  const [topic, cards] = await Promise.all([
    supabase.from("topics").select("name, category").eq("id", topicId).maybeSingle(),
    supabase
      .from("flashcards")
      .select(`${CARD_COLUMNS}, due_on`)
      .eq("topic_id", topicId)
      .order("id", { ascending: false })
      .limit(limit),
  ]);
  const error = topic.error ?? cards.error;
  if (error) throw new Error("Could not load the flashcards", { cause: error });
  if (!topic.data || !cards.data) return null;
  return {
    name: String(topic.data.name),
    category: String(topic.data.category),
    cards: cards.data.map((row) => ({ ...toCard(row), dueOn: String(row.due_on) })),
  };
}

/** One of the user's own cards. */
export async function getCard(cardId: number): Promise<ReviewCard | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("flashcards")
    .select(CARD_COLUMNS)
    .eq("id", cardId)
    .maybeSingle();
  if (error) throw new Error("Could not load the flashcard", { cause: error });
  return data && toCard(data);
}

export async function updateCard(cardId: number, { front, back }: CardText): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("flashcards")
    .update({ front, back })
    .eq("id", cardId)
    .select("id")
    .single();
  if (error) console.error("Could not change a flashcard:", error.message);
  return !error;
}

export async function deleteCard(cardId: number): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("flashcards")
    .delete()
    .eq("id", cardId)
    .select("id")
    .single();
  if (error) console.error("Could not delete a flashcard:", error.message);
  return !error;
}

type BeginCards =
  | { status: "ok"; id: string; after: number }
  | { status: "ready"; topic: number }
  | { status: "busy" }
  | { status: "limit" }
  | { status: "none" };

/** Counts a new set as one question. It is free when the newest answers already have cards. */
export function beginCards(userId: string, plan: PlanId, chatId: string) {
  return call<BeginCards>("begin_card_set", {
    p_user_id: userId,
    p_chat_id: chatId,
    p_question_limit: PLANS[plan].questionsPerDay,
  });
}

/** The same for a file. "none" means that it is gone or cannot be used. */
export function beginFileCards(userId: string, plan: PlanId, uploadId: string) {
  return call<Exclude<BeginCards, { status: "ok" }> | { status: "ok"; id: string }>(
    "begin_file_card_set",
    {
      p_user_id: userId,
      p_upload_id: uploadId,
      p_question_limit: PLANS[plan].questionsPerDay,
    },
  );
}

/** Returns the topic the cards are under. */
export function saveCards(setId: string, category: string, topic: string, cards: CardText[]) {
  return call<number>("save_card_set", {
    p_set_id: setId,
    p_category: category,
    p_topic: topic,
    p_cards: cards,
  });
}

/** Gives the question back. */
export function cancelCards(setId: string) {
  return callRepeatable("cancel_card_set", { p_set_id: setId });
}

/** `reviews` is how many the card had before, so that sending a review twice is safe. */
export function saveReview(
  userId: string,
  cardId: number,
  reviews: number,
  rating: Rating,
  next: Schedule,
) {
  return call<boolean>("review_card", {
    p_user_id: userId,
    p_card_id: cardId,
    p_reviews: reviews,
    p_rating: rating,
    p_interval_days: next.intervalDays,
    p_ease: next.ease,
  });
}
