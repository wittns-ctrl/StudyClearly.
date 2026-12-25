import "server-only";
import { cache } from "react";
import { LIMITS } from "@/lib/ai/settings";
import { PLANS, questionLimitMessage, type PlanId } from "@/lib/plans";
import type { Answer } from "@/lib/ai/answer";
import type { QuickFixId } from "@/lib/quick-fixes";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlan } from "@/lib/subscriptions";
import { createClient } from "@/lib/supabase/server";

// Reserving, counting and saving answers. The database functions behind these
// can be called only with the secret key; see 20261222090000_create_answers.sql.

export const QUICK_FIX_LIMIT_MESSAGE =
  "You have used all your quick fixes for today. You can still ask questions.";
export const HINT_LIMIT_MESSAGE =
  "You have used all your extra hints for today. You can still show the answer.";

type BeginStatus = "ok" | "done" | "busy" | "limit" | "none";
type GuestStatus = { status: "ok" | "guest" | "network" | "all"; left: number };

export async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await createAdminClient().rpc(name, args);
  if (error) throw new Error(`${name} failed: ${error.message}`);
  return data as T;
}

// Status 0 means no reply arrived, such as a dropped connection; the others are passing
// gateway errors. Errors from the function itself are not retried.
const PASSING_STATUSES = [0, 502, 503, 504, 520];
const REPEAT_ATTEMPTS = 3;
const REPEAT_DELAY_MS = 500;

/**
 * Like call, but tries again after a passing network error. Only for functions that are
 * safe to run twice, because the first attempt may have reached the database.
 */
export async function callRepeatable(name: string, args: Record<string, unknown>): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    const { error, status } = await createAdminClient().rpc(name, args);
    if (!error) return;
    if (!PASSING_STATUSES.includes(status) || attempt === REPEAT_ATTEMPTS)
      throw new Error(`${name} failed: ${error.message}`);
    console.warn(`${name} attempt ${attempt} failed, trying again: ${error.message}`);
    await new Promise((resolve) => setTimeout(resolve, REPEAT_DELAY_MS));
  }
}

export type LimitReached = {
  error: string;
  /** True when a bigger plan would help. */ upgrade: boolean;
};

/** Questions used today, not counting quick fixes. Null if it could not be read. */
export const questionsToday = cache(async (userId: string): Promise<number | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_usage")
    .select("questions")
    .eq("user_id", userId)
    .eq("day", new Date().toISOString().slice(0, 10))
    .maybeSingle();
  if (error) {
    console.error("Could not read daily usage:", error.message);
    return null;
  }
  return data?.questions ?? 0;
});

/** Set when a user has no questions left today on their plan. Lets them keep their text. */
export async function dailyLimit(userId: string): Promise<LimitReached | null> {
  const [used, { plan }] = await Promise.all([questionsToday(userId), getPlan(userId)]);
  // beginAnswer enforces the limit, so a failed check here is not a problem.
  if ((used ?? 0) < PLANS[plan].questionsPerDay) return null;
  return { error: questionLimitMessage(plan), upgrade: plan !== "pro" };
}

export function beginAnswer(
  userId: string,
  plan: PlanId,
  sourceId: number,
  quickFix: QuickFixId | null,
) {
  return call<BeginStatus>("begin_answer", {
    p_user_id: userId,
    p_source_id: sourceId,
    p_quick_fix: quickFix,
    p_question_limit: PLANS[plan].questionsPerDay,
    p_quick_fix_limit: LIMITS.quickFixesPerDay,
  });
}

/** Safe to repeat: a second copy of the same answer is ignored. */
export function saveAnswer(sourceId: number, quickFix: QuickFixId | null, answer: Answer) {
  return callRepeatable("save_answer", {
    p_source_id: sourceId,
    p_quick_fix: quickFix,
    p_content: answer.content,
    p_links: answer.links,
    p_hint: answer.hint,
  });
}

export function releaseAnswer(sourceId: number, quickFix: QuickFixId | null) {
  return callRepeatable("release_answer", { p_source_id: sourceId, p_quick_fix: quickFix });
}

export function beginGuestAnswer(guestId: string, networkHash: string, isQuickFix: boolean) {
  return call<GuestStatus>("begin_guest_answer", {
    p_guest_id: guestId,
    p_network_hash: networkHash,
    p_is_quick_fix: isQuickFix,
    p_guest_limit: LIMITS.guestQuestions,
    p_network_limit: LIMITS.guestAnswersPerNetwork,
    p_all_limit: LIMITS.guestAnswersInTotal,
  });
}

export function refundGuestQuestion(guestId: string) {
  return call<null>("refund_guest_question", { p_guest_id: guestId });
}
