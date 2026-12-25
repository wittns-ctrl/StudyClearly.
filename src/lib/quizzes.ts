import "server-only";
import { LIMITS } from "@/lib/ai/settings";
import { call, callRepeatable } from "@/lib/answers";
import { findCategory } from "@/lib/categories";
import { isUuid } from "@/lib/chats";
import { PLANS, type PlanId } from "@/lib/plans";
import type { EducationLevel } from "@/lib/preferences";
import { readQuestions, type Quiz, type QuizAnswer, type QuizQuestion } from "@/lib/quiz";
import { createClient } from "@/lib/supabase/server";

// Saved quizzes. Reading goes through row level security; writing goes through database
// functions that need the secret key and check the owner. See 20270102090000_quizzes.sql.

type BeginQuiz =
  | { status: "ok"; id: string }
  | { status: "ready"; id: string }
  | { status: "busy" }
  | { status: "limit" }
  | { status: "none" };

/** One of the user's own answers, with its chat's subject and level. */
export async function getAnswer(messageId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select("content, chats!inner(category, education_level)")
    .eq("id", messageId)
    .eq("role", "assistant")
    .maybeSingle<{
      content: string;
      chats: { category: string; education_level: EducationLevel | null };
    }>();
  if (error) throw new Error("Could not load the answer", { cause: error });
  if (!data) return null;
  return {
    content: data.content,
    category: findCategory(data.chats.category)?.id ?? "general",
    level: data.chats.education_level,
  };
}

export type SavedQuiz = Quiz & { id: string; level: EducationLevel | null };

/** One of the user's own quizzes. */
export async function getQuiz(quizId: unknown): Promise<SavedQuiz | null> {
  if (!isUuid(quizId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quizzes")
    .select("questions, topics(name), messages(chats(education_level))")
    .eq("id", quizId)
    .maybeSingle<{
      questions: unknown;
      topics: { name: string } | null;
      messages: { chats: { education_level: EducationLevel | null } | null } | null;
    }>();
  if (error) throw new Error("Could not load the quiz", { cause: error });
  const questions = readQuestions(data?.questions);
  if (!data || !questions) return null;
  return {
    id: quizId,
    topic: data.topics?.name ?? "",
    questions,
    level: data.messages?.chats?.education_level ?? null,
  };
}

export type StoredMark = { answer: string; correct: boolean; note: string };
export type Attempt = {
  marks: Record<string, StoredMark>;
  answers: { answer: QuizAnswer; correct: boolean | null }[] | null;
  review: string | null;
};

export async function getAttempt(quizId: string, attemptId: string): Promise<Attempt | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quiz_attempts")
    .select("marks, answers, review")
    .eq("id", attemptId)
    .eq("quiz_id", quizId)
    .maybeSingle<Attempt>();
  if (error) throw new Error("Could not load the quiz attempt", { cause: error });
  return data;
}

/** Counts a new quiz as one question. An answer that already has a quiz is free. */
export function beginQuiz(userId: string, plan: PlanId, messageId: number) {
  return call<BeginQuiz>("begin_quiz", {
    p_user_id: userId,
    p_message_id: messageId,
    p_question_limit: PLANS[plan].questionsPerDay,
  });
}

/** The same for a file. "none" means that it is gone or cannot be used. */
export function beginFileQuiz(userId: string, plan: PlanId, uploadId: string) {
  return call<BeginQuiz>("begin_file_quiz", {
    p_user_id: userId,
    p_upload_id: uploadId,
    p_question_limit: PLANS[plan].questionsPerDay,
  });
}

/** Forgets a quiz or card set whose file was refused. It stays counted, like a refused question. */
export function dropFileStudy(userId: string, uploadId: string) {
  return callRepeatable("drop_file_study", { p_user_id: userId, p_upload_id: uploadId });
}

export function saveQuiz(
  quizId: string,
  category: string,
  topic: string,
  questions: QuizQuestion[],
) {
  return callRepeatable("save_quiz", {
    p_quiz_id: quizId,
    p_category: category,
    p_topic: topic,
    p_questions: questions,
  });
}

/** Gives the question back. */
export function cancelQuiz(quizId: string) {
  return callRepeatable("cancel_quiz", { p_quiz_id: quizId });
}

/** False when none are left today. */
export function takeStudyTool(userId: string) {
  return call<boolean>("use_study_tool", {
    p_user_id: userId,
    p_limit: LIMITS.studyToolsPerDay,
  });
}

export function refundStudyTool(userId: string) {
  return call<null>("refund_study_tool", { p_user_id: userId });
}

export function saveQuizMark(
  userId: string,
  quizId: string,
  attemptId: string,
  question: number,
  mark: StoredMark,
) {
  return call<boolean>("save_quiz_mark", {
    p_user_id: userId,
    p_quiz_id: quizId,
    p_attempt_id: attemptId,
    p_question: question,
    p_mark: mark,
  });
}

export function finishQuiz(
  userId: string,
  quizId: string,
  attemptId: string,
  answers: { answer: QuizAnswer; correct: boolean | null }[],
  { score, total }: { score: number; total: number },
) {
  return call<boolean>("finish_quiz", {
    p_user_id: userId,
    p_quiz_id: quizId,
    p_attempt_id: attemptId,
    p_answers: answers,
    p_score: score,
    p_total: total,
  });
}

export function saveQuizReview(userId: string, attemptId: string, review: string) {
  return callRepeatable("save_quiz_review", {
    p_user_id: userId,
    p_attempt_id: attemptId,
    p_review: review,
  });
}
