import "server-only";
import type { MockTopic } from "@/lib/ai/mock";
import { call, callRepeatable } from "@/lib/answers";
import { CATEGORIES, findCategory, type CategoryId } from "@/lib/categories";
import { isUuid } from "@/lib/chats";
import { newTopic, today } from "@/lib/exam-plans";
import {
  byNeed,
  readMock,
  type MockMark,
  type MockQuestion,
  type MockSize,
  type TopicResult,
} from "@/lib/mock-exam";
import { PLANS, type PlanId } from "@/lib/plans";
import type { TopicProgress } from "@/lib/progress";
import { readQuestions, scoreOf, type QuizAnswer } from "@/lib/quiz";
import { getTopics, screenTopics } from "@/lib/study-progress";
import { createClient } from "@/lib/supabase/server";

// Saved mock exams. Reading goes through row level security; writing goes through database
// functions that need the secret key and check the owner. See 20270110090000_mock_exams.sql.

type MockTopicRow = { score: number; total: number; topics: { id: number; name: string } };
type MockRow = {
  id: string;
  category: string;
  length: number;
  begun_at: string | null;
  finished_at: string | null;
  created_at: string;
  score: number | null;
  total: number | null;
  mock_exam_topics: MockTopicRow[];
};

export type MockSummary = {
  id: string;
  category: CategoryId;
  length: number;
  topics: { id: number; name: string; score: number; total: number }[];
  begun: boolean;
  /** Null until it is marked. */
  result: { score: number; total: number } | null;
  /** When it was finished, or made. */
  on: string;
};

const SUMMARY =
  "id, category, length, begun_at, finished_at, created_at, score, total, mock_exam_topics(score, total, topics(id, name))";

const toSummary = (row: MockRow): MockSummary => ({
  id: row.id,
  category: findCategory(row.category)?.id ?? "general",
  length: row.length,
  topics: row.mock_exam_topics.map(({ score, total, topics }) => ({ ...topics, score, total })),
  begun: row.begun_at !== null,
  result: row.finished_at ? { score: row.score ?? 0, total: row.total ?? 0 } : null,
  on: row.finished_at ?? row.created_at,
});

const MAX_LISTED = 10;

/** The latest exams, those not finished first. */
export async function listMocks(): Promise<MockSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("mock_exams")
    .select(SUMMARY)
    .not("questions", "is", null)
    .order("created_at", { ascending: false })
    .limit(MAX_LISTED)
    .overrideTypes<MockRow[], { merge: false }>();
  if (error) throw new Error("Could not load the mock exams", { cause: error });
  const mocks = data.map(toSummary);
  return [...mocks.filter(({ result }) => !result), ...mocks.filter(({ result }) => result)];
}

export type SavedMock = MockSummary & {
  questions: MockQuestion[];
  answers: QuizAnswer[];
  timed: boolean;
  begunAt: string | null;
  marks: MockMark[] | null;
  ownMarks: number[];
};

/** One of the user's own exams, once it is written. */
export async function getMock(mockId: unknown): Promise<SavedMock | null> {
  if (!isUuid(mockId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("mock_exams")
    .select(`${SUMMARY}, questions, answers, timed, marks, own_marks`)
    .eq("id", mockId)
    .maybeSingle()
    .overrideTypes<
      MockRow & {
        questions: unknown;
        answers: QuizAnswer[] | null;
        timed: boolean;
        marks: MockMark[] | null;
        own_marks: number[];
      },
      { merge: false }
    >();
  if (error) throw new Error("Could not load the mock exam", { cause: error });
  const questions = readMock(data?.questions);
  if (!data || !questions) return null;
  return {
    ...toSummary(data),
    questions,
    answers: data.answers ?? questions.map(() => null),
    timed: data.timed,
    begunAt: data.begun_at,
    marks: data.marks,
    ownMarks: data.own_marks,
  };
}

/** What an exam can be about: an exam plan, or a subject. The topics that need it most are first. */
export type MockSource = {
  id: string;
  label: string;
  category: CategoryId;
  topics: { id: number; name: string }[];
};

export async function getMockSources(
  userId: string,
): Promise<{ plans: MockSource[]; subjects: MockSource[] }> {
  const supabase = await createClient();
  const [progress, plans] = await Promise.all([
    getTopics(userId),
    supabase
      .from("exam_plans")
      .select("id, name, category, exam_plan_topics(topics(id, name))")
      .gte("exam_on", today())
      .order("exam_on")
      .overrideTypes<
        {
          id: string;
          name: string;
          category: string;
          exam_plan_topics: { topics: { id: number; name: string } }[];
        }[],
        { merge: false }
      >(),
  ]);
  if (plans.error) throw new Error("Could not load the exam plans", { cause: plans.error });
  const known = new Map(progress.map((topic) => [topic.id, topic]));
  const inOrder = (topics: TopicProgress[]) =>
    topics.toSorted(byNeed).map(({ id, name }) => ({ id, name }));
  return {
    plans: plans.data.flatMap(({ id, name, category, exam_plan_topics }) => {
      const subject = findCategory(category)?.id;
      if (!subject) return [];
      const topics = exam_plan_topics.map(
        ({ topics: topic }) => known.get(topic.id) ?? newTopic(topic, category),
      );
      return [{ id, label: name, category: subject, topics: inOrder(topics) }];
    }),
    subjects: CATEGORIES.flatMap(({ id, label }) => {
      const topics = progress.filter(({ category }) => category === id);
      return topics.length > 0 ? [{ id, label, category: id, topics: inOrder(topics) }] : [];
    }),
  };
}

/** Enough to show what was taught, and what not to ask again. */
const MAX_SEEN = 10;

/**
 * The topics of a new exam, as the AI gets them. "refused" if a name typed for a plan does not
 * pass the safety check, and null if a topic is not the user's.
 */
export async function getMockTopics(
  userId: string,
  topicIds: number[],
): Promise<MockTopic[] | "refused" | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("topics")
    .select("id, name, screened, quizzes(questions)")
    .in("id", topicIds)
    .overrideTypes<
      { id: number; name: string; screened: boolean; quizzes: { questions: unknown }[] }[],
      { merge: false }
    >();
  if (error) throw new Error("Could not load the topics", { cause: error });
  if (data.length !== topicIds.length) return null;
  const typed = data.filter(({ screened }) => !screened);
  if (typed.length > 0 && !(await screenTopics(userId, typed))) return "refused";
  // As chosen: the first ones get the extra questions.
  return topicIds.map((id) => {
    const topic = data.find((other) => other.id === id)!;
    const seen = topic.quizzes.flatMap(({ questions }) => readQuestions(questions) ?? []);
    return { id, name: topic.name, seen: seen.slice(-MAX_SEEN).map(({ question }) => question) };
  });
}

/** Counts the exam as `size.cost` questions. */
export function beginMock(
  userId: string,
  plan: PlanId,
  mock: { id: string; category: CategoryId; size: MockSize; topicIds: number[] },
) {
  return call<"ok" | "ready" | "busy" | "limit" | "none">("begin_mock_exam", {
    p_user_id: userId,
    p_mock_id: mock.id,
    p_category: mock.category,
    p_length: mock.size.length,
    p_topic_ids: mock.topicIds,
    p_cost: mock.size.cost,
    p_question_limit: PLANS[plan].questionsPerDay,
  });
}

export const saveMock = (mockId: string, questions: MockQuestion[]) =>
  callRepeatable("save_mock_exam", { p_mock_id: mockId, p_questions: questions });

/** Gives the questions back. */
export const cancelMock = (mockId: string) =>
  callRepeatable("cancel_mock_exam", { p_mock_id: mockId });

export const setMockClock = (userId: string, mockId: string, timed: boolean) =>
  call<boolean>("set_mock_clock", { p_user_id: userId, p_mock_id: mockId, p_timed: timed });

export const saveMockAnswers = (userId: string, mockId: string, answers: QuizAnswer[]) =>
  call<boolean>("save_mock_answers", {
    p_user_id: userId,
    p_mock_id: mockId,
    p_answers: answers,
  });

export const beginMarking = (userId: string, mockId: string, answers: QuizAnswer[]) =>
  call<"ok" | "busy" | "done" | "none">("begin_mock_marking", {
    p_user_id: userId,
    p_mock_id: mockId,
    p_answers: answers,
  });

export const cancelMarking = (mockId: string) =>
  callRepeatable("cancel_mock_marking", { p_mock_id: mockId });

export function finishMock(
  mockId: string,
  answers: QuizAnswer[],
  marks: MockMark[],
  topics: TopicResult[],
) {
  const { score, total } = scoreOf(marks);
  return callRepeatable("finish_mock_exam", {
    p_mock_id: mockId,
    p_answers: answers,
    p_marks: marks,
    p_score: score,
    p_total: total,
    p_topics: topics,
  });
}

export const setOwnMark = (userId: string, mockId: string, index: number, on: boolean) =>
  call<boolean>("set_mock_own_mark", {
    p_user_id: userId,
    p_mock_id: mockId,
    p_question: index,
    p_on: on,
  });
