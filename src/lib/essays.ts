import "server-only";
import { call, callRepeatable } from "@/lib/answers";
import type { SaveEnvelope, SaveProblem } from "@/lib/auto-save";
import { isUuid } from "@/lib/chats";
import {
  findKind,
  MAX_ESSAYS,
  type EssayFeedback,
  type EssayPart,
  type EssayText,
} from "@/lib/essay";
import { PLANS, type PlanId } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

// Saved essays. Row level security limits reading and deleting to the user's own essays; the rest
// goes through database functions that need the secret key and check the owner. See
// 20270112090000_essays.sql.

export type EssaySummary = { id: string; question: string; kind: string; updatedAt: string };

/** The user's essays, the last changed first. */
export async function listEssays(): Promise<EssaySummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("essays")
    .select("id, question, kind, updated_at")
    .order("updated_at", { ascending: false })
    .order("id")
    .limit(MAX_ESSAYS);
  if (error) throw new Error("Could not load essays", { cause: error });
  return data.map(({ id, question, kind, updated_at }) => ({
    id,
    question,
    kind: findKind(kind)?.label ?? "Essay",
    updatedAt: updated_at,
  }));
}

export type Reviewed = { question: string; draft: string; feedback: EssayFeedback };
export type Essay = EssayText & {
  id: string;
  version: string;
  /** Null until the learner asks for help with the plan. */
  planQuestions: string[] | null;
  order: EssayPart[] | null;
  /** The latest feedback, with the draft that it is about. */
  reviewed: Reviewed | null;
};

/** One of the user's own essays. */
export async function getEssay(essayId: unknown): Promise<Essay | null> {
  if (!isUuid(essayId)) return null;
  const supabase = await createClient();
  const [essay, feedback] = await Promise.all([
    supabase
      .from("essays")
      .select("kind, question, draft, plan_questions, plan_answers, plan_order, version")
      .eq("id", essayId)
      .maybeSingle(),
    supabase
      .from("essay_feedback")
      .select("question, draft, feedback")
      .eq("essay_id", essayId)
      .not("feedback", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<Reviewed>(),
  ]);
  const error = essay.error ?? feedback.error;
  if (error) throw new Error("Could not load the essay", { cause: error });
  if (!essay.data) return null;
  return {
    id: essayId,
    kind: findKind(essay.data.kind)?.id ?? "essay",
    question: essay.data.question,
    draft: essay.data.draft,
    answers: essay.data.plan_answers,
    planQuestions: essay.data.plan_questions,
    order: essay.data.plan_order,
    version: essay.data.version,
    reviewed: feedback.data,
  };
}

/** Saves an essay as it is being written. Safe to repeat with the same version. */
export function saveEssay(userId: string, essay: EssayText & SaveEnvelope) {
  return call<"ok" | SaveProblem>("save_essay", {
    p_user_id: userId,
    p_essay_id: essay.id,
    p_is_new: essay.isNew,
    p_known: essay.known,
    p_version: essay.version,
    p_kind: essay.kind,
    p_question: essay.question,
    p_draft: essay.draft,
    p_answers: essay.answers,
    p_copy_of: essay.copyOf,
    p_limit: MAX_ESSAYS,
  });
}

export async function deleteEssay(essayId: string): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.from("essays").delete().eq("id", essayId);
  if (error) console.error("Could not delete an essay:", error.message);
  return !error;
}

type Begun = "ok" | "ready" | "busy" | "limit" | "none";

/** Counts help with the plan as one question, once for each essay. */
export function beginPlan(userId: string, plan: PlanId, essayId: string) {
  return call<Begun>("begin_essay_plan", {
    p_user_id: userId,
    p_essay_id: essayId,
    p_question_limit: PLANS[plan].questionsPerDay,
  });
}

export function savePlan(essayId: string, questions: string[]) {
  return callRepeatable("save_essay_plan", { p_essay_id: essayId, p_questions: questions });
}

/** `refund` gives the question back: for failures of ours, not for refused texts. */
export function cancelPlan(essayId: string, refund: boolean) {
  return callRepeatable("cancel_essay_plan", { p_essay_id: essayId, p_refund: refund });
}

/** False if the essay is gone. */
export function saveOrder(userId: string, essayId: string, order: EssayPart[]) {
  return call<boolean>("save_essay_order", {
    p_user_id: userId,
    p_essay_id: essayId,
    p_order: order,
  });
}

/** Counts feedback on the saved draft as one question. The same draft again is free. */
export function beginFeedback(userId: string, plan: PlanId, essayId: string) {
  return call<
    | { status: "ok" | "ready"; id: string }
    | { status: "busy" }
    | { status: "limit" }
    | { status: "none" }
  >("begin_essay_feedback", {
    p_user_id: userId,
    p_essay_id: essayId,
    p_question_limit: PLANS[plan].questionsPerDay,
  });
}

/** The draft that some feedback was reserved for. */
export async function getReservedDraft(feedbackId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("essay_feedback")
    .select("question, draft")
    .eq("id", feedbackId)
    .single<{ question: string; draft: string }>();
  if (error) throw new Error("Could not load the draft", { cause: error });
  return data;
}

export function saveFeedback(feedbackId: string, feedback: EssayFeedback) {
  return callRepeatable("save_essay_feedback", {
    p_feedback_id: feedbackId,
    p_feedback: feedback,
  });
}

/** `refund` as in cancelPlan. */
export function cancelFeedback(feedbackId: string, refund: boolean) {
  return callRepeatable("cancel_essay_feedback", { p_feedback_id: feedbackId, p_refund: refund });
}
