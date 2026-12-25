import { addDays, type TopicProgress } from "@/lib/progress";

// The rules of the exam planner, shared by the browser and the server. A plan is worked out again
// each day from what the learner knows by then, so a day off only moves work to the days left.

export const PLAN_MINUTES = [20, 30, 45, 60, 90] as const;
export const DEFAULT_MINUTES = 30;
export const MAX_PLAN_TOPICS = 30;
export const MAX_PLAN_NAME_LENGTH = 80;
export const MAX_TOPIC_LENGTH = 80;
const MAX_DAYS_AHEAD = 365;

/** Monday first, with the numbers of Date.getUTCDay(). */
export const WEEKDAYS = [
  { day: 1, short: "Mon", long: "Monday" },
  { day: 2, short: "Tue", long: "Tuesday" },
  { day: 3, short: "Wed", long: "Wednesday" },
  { day: 4, short: "Thu", long: "Thursday" },
  { day: 5, short: "Fri", long: "Friday" },
  { day: 6, short: "Sat", long: "Saturday" },
  { day: 0, short: "Sun", long: "Sunday" },
] as const;

export type ExamPlan = {
  id: string;
  name: string;
  category: string;
  /** A UTC day, such as "2027-06-01". */
  examOn: string;
  /** Free time on each study day. */
  minutes: number;
  weekdays: number[];
};

export type TaskKind = "learn" | "practise";
const TASK_MINUTES: Record<TaskKind, number> = { learn: 20, practise: 10 };

export type PlanStep = { topicId: number; kind: TaskKind; minutes: number };
export type PlanTask = PlanStep & { id: number; done: boolean };
export type PlanDay = { day: string; steps: PlanStep[] };

/** A topic in a plan, with its finished tasks from before today. */
export type PlanTopic = TopicProgress & {
  sessions: number;
  isLearned: boolean;
  lastDone: string | null;
};

export const daysUntil = (day: string, today: string) =>
  Math.round((Date.parse(day) - Date.parse(today)) / (24 * 60 * 60 * 1000));

/** The first and last exam dates that can be chosen. */
export const examDates = (today: string) => ({
  min: addDays(today, 1),
  max: addDays(today, MAX_DAYS_AHEAD),
});

/** Days to wait after the first, second, third… time a topic is studied. */
const GAPS = [1, 2, 4, 7, 12, 20];
/** Strong topics wait at least this long, and weak ones no longer than that. */
const STRONG_GAP = 7;
const WEAK_GAP = 3;
/** In the last days before the exam, everything comes back once more. */
const FINAL_DAYS = 3;
const FINAL_GAP = 2;
const GOOD_SCORE = 80;

const isWeak = ({ level, quizScore }: TopicProgress) =>
  level === "learning" && quizScore !== null && quizScore < GOOD_SCORE;

/** How much a topic needs practice. Lower comes first. */
export function rank(topic: TopicProgress): number {
  if (topic.level === "strong") return 3;
  if (topic.level === "new") return 1;
  return isWeak(topic) ? 0 : 2;
}

const later = (a: string | null, b: string | null) => ((a ?? "") > (b ?? "") ? a : b);

/**
 * The steps for each study day from `from` to the day before the exam. Topics studied least come
 * first, and among those the weakest, so every topic gets its turn. After that, each one returns
 * with longer and longer waits. `todayTasks` are the tasks chosen for the day before `from`.
 */
export function planDays(
  plan: Pick<ExamPlan, "examOn" | "minutes" | "weekdays">,
  topics: PlanTopic[],
  from: string,
  todayTasks: PlanStep[] = [],
): { days: PlanDay[]; uncovered: PlanTopic[] } {
  const yesterday = addDays(from, -1);
  const states = topics.map((topic) => {
    const task = todayTasks.find(({ topicId }) => topicId === topic.id);
    const last = later(topic.lastStudied, topic.lastDone);
    return {
      topic,
      rank: rank(topic),
      sessions: topic.sessions + (task ? 1 : 0),
      last: task ? later(last, yesterday) : last,
      needsLearning:
        topic.level === "new" &&
        topic.quizId === null &&
        topic.cards === 0 &&
        !topic.isLearned &&
        task?.kind !== "learn",
      // Only until it is studied again: then it is hoped to be better known.
      weak: isWeak(topic) && !task,
      strong: topic.level === "strong",
    };
  });

  const isDue = (state: (typeof states)[number], day: string) => {
    if (state.last === null) return true;
    let gap = GAPS[Math.min(Math.max(state.sessions, 1), GAPS.length) - 1];
    if (state.strong) gap = Math.max(gap, STRONG_GAP);
    if (state.weak) gap = Math.min(gap, WEAK_GAP);
    if (daysUntil(plan.examOn, day) <= FINAL_DAYS) gap = Math.min(gap, FINAL_GAP);
    return daysUntil(day, state.last) >= gap;
  };

  const days: PlanDay[] = [];
  for (let day = from; day < plan.examOn; day = addDays(day, 1)) {
    if (!plan.weekdays.includes(new Date(day).getUTCDay())) continue;
    const steps: PlanStep[] = [];
    let left = plan.minutes;
    const due = states
      .filter((state) => isDue(state, day))
      .sort(
        (a, b) =>
          a.sessions - b.sessions ||
          a.rank - b.rank ||
          (a.topic.quizScore ?? 100) - (b.topic.quizScore ?? 100) ||
          (a.last ?? "").localeCompare(b.last ?? "") ||
          a.topic.id - b.topic.id,
      );
    for (const state of due) {
      const kind: TaskKind = state.needsLearning ? "learn" : "practise";
      const minutes = TASK_MINUTES[kind];
      if (minutes > left) continue;
      left -= minutes;
      steps.push({ topicId: state.topic.id, kind, minutes });
      state.sessions += 1;
      state.last = day;
      state.needsLearning = false;
      state.weak = false;
    }
    if (steps.length > 0) days.push({ day, steps });
  }
  return {
    days,
    uncovered: states
      .filter(({ sessions, last }) => sessions === 0 && last === null)
      .map(({ topic }) => topic),
  };
}

/** The names in a list typed or pasted by the learner, one on each line. */
export function readTopicNames(text: string): string[] {
  const names = new Map<string, string>();
  for (const line of text.split(/[\n;]/)) {
    const name = line
      // Bullets and numbers in front.
      .replace(/^\s*(?:[-*•–]|\d{1,2}[.)])\s+/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()];
}

/** What the form sends. */
export type PlanInput = {
  name: string;
  category: string;
  examOn: string;
  minutes: number;
  weekdays: number[];
  topicIds: number[];
  newTopics: string;
};
export type CheckedPlan = Omit<PlanInput, "newTopics"> & { newTopics: string[] };

/** Checks the form, in the browser and again on the server. The subject is checked there only. */
export function checkPlan(input: PlanInput, today: string): CheckedPlan | { error: string } {
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const numbers = (value: unknown): number[] =>
    Array.isArray(value) ? [...new Set(value.filter(Number.isSafeInteger))] : [];

  const name = text(input?.name).replace(/\s+/g, " ").trim();
  if (!name) return { error: "Give your exam a name." };
  if (name.length > MAX_PLAN_NAME_LENGTH) return { error: "Please use a shorter name." };

  const examOn = text(input.examOn);
  const { min, max } = examDates(today);
  const time = /^\d{4}-\d{2}-\d{2}$/.test(examOn) ? Date.parse(examOn) : NaN;
  if (Number.isNaN(time)) return { error: "Choose the date of your exam." };
  if (examOn < min) return { error: "Choose a date after today." };
  if (examOn > max) return { error: "Choose a date within the next year." };

  const newTopics = readTopicNames(text(input.newTopics));
  const topicIds = numbers(input.topicIds);
  if (topicIds.length + newTopics.length === 0) return { error: "Add at least one topic." };
  if (topicIds.length + newTopics.length > MAX_PLAN_TOPICS) {
    return { error: `Choose up to ${MAX_PLAN_TOPICS} topics. You can join small ones together.` };
  }
  if (newTopics.some((topic) => topic.length > MAX_TOPIC_LENGTH)) {
    return { error: `Keep each topic under ${MAX_TOPIC_LENGTH} letters, one on each line.` };
  }

  const weekdays = numbers(input.weekdays).filter((day) => day >= 0 && day <= 6);
  if (weekdays.length === 0) return { error: "Choose at least one day to study." };
  if (!PLAN_MINUTES.some((option) => option === input.minutes)) {
    return { error: "Choose how much time you have." };
  }
  return {
    name,
    category: text(input.category),
    examOn,
    minutes: input.minutes,
    weekdays,
    topicIds,
    newTopics,
  };
}

export function daysLeftLabel(days: number): string {
  if (days < 0) return "This exam has passed";
  if (days === 0) return "Today. Good luck!";
  return days === 1 ? "Tomorrow" : `${days} days to go`;
}
