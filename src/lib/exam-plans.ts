import "server-only";
import { call } from "@/lib/answers";
import {
  daysUntil,
  planDays,
  type CheckedPlan,
  type ExamPlan,
  type PlanDay,
  type PlanTask,
  type PlanTopic,
} from "@/lib/exam-plan";
import { addDays, type TopicProgress, utcDay } from "@/lib/progress";
import { getTopics } from "@/lib/study-progress";
import { createClient } from "@/lib/supabase/server";

// Saved exam plans. Row level security limits reading to the user's own rows; writing goes through
// database functions that need the secret key and check the owner. See 20270105090000_exam_plans.sql.

const PLAN_COLUMNS = "id, name, category, exam_on, minutes, weekdays, planned_on";
type PlanRow = {
  id: string;
  name: string;
  category: string;
  exam_on: string;
  minutes: number;
  weekdays: number[];
  planned_on: string | null;
};
const toPlan = ({ id, name, category, exam_on, minutes, weekdays }: PlanRow): ExamPlan => ({
  id,
  name,
  category,
  examOn: exam_on,
  minutes,
  weekdays,
});

export const today = () => utcDay(Date.now());

/** Every plan: exams ahead, the nearest first, then those that have passed. */
export async function listPlans(): Promise<(ExamPlan & { daysLeft: number })[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exam_plans")
    .select(PLAN_COLUMNS)
    .order("exam_on")
    .order("created_at");
  if (error) throw new Error("Could not load the exam plans", { cause: error });
  const now = today();
  const plans = (data as PlanRow[]).map((row) => ({
    ...toPlan(row),
    daysLeft: daysUntil(row.exam_on, now),
  }));
  return [
    ...plans.filter(({ daysLeft }) => daysLeft >= 0),
    ...plans.filter(({ daysLeft }) => daysLeft < 0).reverse(),
  ];
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function readPlan(planId: unknown) {
  if (typeof planId !== "string" || !UUID.test(planId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exam_plans")
    .select(`${PLAN_COLUMNS}, exam_plan_topics(topics(id, name))`)
    .eq("id", planId)
    .maybeSingle()
    .overrideTypes<
      PlanRow & { exam_plan_topics: { topics: { id: number; name: string } }[] },
      { merge: false }
    >();
  if (error) throw new Error("Could not load the exam plan", { cause: error });
  if (!data) return null;
  return {
    plan: toPlan(data),
    plannedOn: data.planned_on,
    topics: data.exam_plan_topics
      .map(({ topics }) => topics)
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** A plan with its topics' names, to edit. Null if it is not the user's. */
export async function getPlanToEdit(planId: unknown) {
  const found = await readPlan(planId);
  return found && { plan: found.plan, topics: found.topics };
}

export type OpenPlan = {
  plan: ExamPlan;
  daysLeft: number;
  topics: PlanTopic[];
  tasks: PlanTask[];
  /** The study days after today. */
  upcoming: PlanDay[];
  /** Topics that do not fit in the time left. */
  uncovered: PlanTopic[];
};

type TaskRow = {
  id: number;
  topic_id: number;
  day: string;
  kind: PlanTask["kind"];
  minutes: number;
  done: boolean;
};

async function readTasks(planId: string): Promise<TaskRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plan_tasks")
    .select("id, topic_id, day, kind, minutes, done")
    .eq("plan_id", planId)
    .order("id");
  if (error) throw new Error("Could not load the plan's tasks", { cause: error });
  return data;
}

/** A plan as it stands today. Chooses today's tasks if this is the first look of the day. */
export async function openPlan(userId: string, planId: unknown): Promise<OpenPlan | null> {
  const found = await readPlan(planId);
  if (!found) return null;
  const { plan, plannedOn } = found;
  const now = today();
  const [progress, rows] = await Promise.all([getTopics(userId), readTasks(plan.id)]);
  const topics = found.topics.map((topic): PlanTopic => {
    const earlier = rows.filter(
      ({ topic_id, done, day }) => topic_id === topic.id && done && day < now,
    );
    return {
      ...(progress.find(({ id }) => id === topic.id) ?? newTopic(topic, plan.category)),
      sessions: earlier.length,
      isLearned: earlier.some(({ kind }) => kind === "learn"),
      lastDone:
        earlier
          .map(({ day }) => day)
          .sort()
          .at(-1) ?? null,
    };
  });

  let todayRows = rows.filter(({ day }) => day === now);
  if (plannedOn !== now && plan.examOn > now) {
    // After a change to the plan, the tasks already done today use up some of its time.
    const minutes = plan.minutes - todayRows.reduce((sum, task) => sum + task.minutes, 0);
    const [first] = planDays(
      { ...plan, minutes },
      topics.filter(({ id }) => !todayRows.some(({ topic_id }) => topic_id === id)),
      now,
    ).days;
    // Not read with readTasks() again: React would repeat its first result.
    todayRows = await call<TaskRow[]>("set_plan_day", {
      p_user_id: userId,
      p_plan_id: plan.id,
      p_day: now,
      p_tasks: first?.day === now ? first.steps : [],
    });
  }

  const tasks = todayRows.map(({ id, topic_id, kind, minutes, done }) => ({
    id,
    topicId: topic_id,
    kind,
    minutes,
    done,
  }));
  const { days, uncovered } = planDays(plan, topics, addDays(now, 1), tasks);
  return { plan, daysLeft: daysUntil(plan.examOn, now), topics, tasks, upcoming: days, uncovered };
}

/** A topic with nothing to practise yet, which topic_progress() leaves out. */
export const newTopic = (
  { id, name }: { id: number; name: string },
  category: string,
): TopicProgress => ({
  id,
  name,
  category,
  level: "new",
  quizScore: null,
  cards: 0,
  cardsKnown: 0,
  cardsDue: 0,
  goodDays: 0,
  lastStudied: null,
  quizId: null,
  quizTakenOn: null,
});

type SaveResult = { status: "ok"; id: string } | { status: "limit" | "none" | "empty" };

export function savePlan(userId: string, planId: string | null, plan: CheckedPlan) {
  return call<SaveResult>("save_exam_plan", {
    p_user_id: userId,
    p_plan_id: planId,
    p_name: plan.name,
    p_category: plan.category,
    p_exam_on: plan.examOn,
    p_minutes: plan.minutes,
    p_weekdays: plan.weekdays,
    p_topic_ids: plan.topicIds,
    p_new_topics: plan.newTopics,
  });
}

export function deletePlan(userId: string, planId: string) {
  return call<boolean>("delete_exam_plan", { p_user_id: userId, p_plan_id: planId });
}

export function setTaskDone(userId: string, taskId: number, done: boolean) {
  return call<boolean>("set_plan_task", { p_user_id: userId, p_task_id: taskId, p_done: done });
}

/** One of the user's own topics. */
export async function getTopic(topicId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("topics")
    .select("name, category")
    .eq("id", topicId)
    .maybeSingle();
  if (error) throw new Error("Could not load the topic", { cause: error });
  return data as { name: string; category: string } | null;
}
