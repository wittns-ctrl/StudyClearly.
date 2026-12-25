import "server-only";
import { screen } from "@/lib/ai/answer";
import { call } from "@/lib/answers";
import type { CategoryId } from "@/lib/categories";
import { DEFAULT_GOAL, type StudyDay, type TopicProgress, utcDay } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";

// What the progress map shows. Row level security limits every query to the user's own rows.

const MAX_KNOWN_TOPICS = 40;

/**
 * The user's latest topics in a subject, so that the AI can use a name again. Names typed for an
 * exam plan go through the safety check first, once, and are left out if they are refused.
 */
export async function topicNames(userId: string, category: CategoryId): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("topics")
    .select("id, name, screened")
    .eq("category", category)
    .order("id", { ascending: false })
    .limit(MAX_KNOWN_TOPICS);
  // Without them, a topic may only get a second name.
  if (error) console.error("Could not read the topics:", error.message);
  const topics = data ?? [];
  const typed = topics.filter((topic) => !topic.screened);
  const areSafe = typed.length === 0 || (await screenTopics(userId, typed));
  return topics.filter((topic) => topic.screened || areSafe).map(({ name }) => name);
}

export async function screenTopics(
  userId: string,
  topics: { id: number; name: string }[],
): Promise<boolean> {
  try {
    if (await screen(topics.map(({ name }) => name))) return false;
  } catch (error) {
    console.warn("Could not check the topic names:", error);
    return false;
  }
  try {
    await call("mark_topics_screened", {
      p_user_id: userId,
      p_topic_ids: topics.map(({ id }) => id),
    });
  } catch (error) {
    // They are only checked again next time.
    console.error("Could not mark the topics as checked:", error);
  }
  return true;
}

export type Badge = { topicId: number; name: string; earnedOn: string };
export type Progress = {
  topics: TopicProgress[];
  history: StudyDay[];
  badges: Badge[];
  goal: number;
  /** The UTC day, such as "2027-01-04". */
  today: string;
};

type TopicRow = {
  topic_id: number;
  name: string;
  category: string;
  level: TopicProgress["level"];
  quiz_score: number | null;
  cards: number;
  cards_known: number;
  cards_due: number;
  good_days: number;
  last_studied: string | null;
  quiz_id: string | null;
  quiz_taken_on: string | null;
};

/** Every topic with something to practise, by name. */
export async function getTopics(userId: string): Promise<TopicProgress[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("topic_progress", { p_user_id: userId }).order("name");
  if (error) throw new Error("Could not load the topics", { cause: error });
  return (data as TopicRow[]).map((row) => ({
    id: row.topic_id,
    name: row.name,
    category: row.category,
    level: row.level,
    quizScore: row.quiz_score,
    cards: row.cards,
    cardsKnown: row.cards_known,
    cardsDue: row.cards_due,
    goodDays: row.good_days,
    lastStudied: row.last_studied,
    quizId: row.quiz_id,
    quizTakenOn: row.quiz_taken_on,
  }));
}

export async function getProgress(userId: string): Promise<Progress> {
  const supabase = await createClient();
  const [topics, history, badges, profile] = await Promise.all([
    getTopics(userId),
    supabase.rpc("study_history"),
    supabase
      .from("topic_badges")
      .select("topic_id, earned_on, topics(name)")
      .order("earned_on", { ascending: false })
      .overrideTypes<{ topic_id: number; earned_on: string; topics: { name: string } }[]>(),
    supabase.from("profiles").select("daily_goal").eq("id", userId).maybeSingle(),
  ]);
  const error = history.error ?? badges.error ?? profile.error;
  if (error) throw new Error("Could not load the progress", { cause: error });
  return {
    topics,
    history: history.data as StudyDay[],
    badges: (badges.data ?? []).map((row) => ({
      topicId: row.topic_id,
      name: row.topics.name,
      earnedOn: row.earned_on,
    })),
    goal: profile.data?.daily_goal ?? DEFAULT_GOAL,
    today: utcDay(Date.now()),
  };
}

export async function saveDailyGoal(userId: string, goal: number): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ daily_goal: goal })
    .eq("id", userId)
    .select("id")
    .single();
  if (error) console.error("Could not save the daily goal:", error.message);
  return !error;
}
