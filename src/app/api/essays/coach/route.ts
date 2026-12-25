import { after } from "next/server";
import { getProfile, getUser } from "@/lib/account";
import { orderIdeas, writeFeedback, writePlanQuestions } from "@/lib/ai/essay";
import { ProviderError } from "@/lib/ai/provider";
import { canGetFeedback, ideasFrom } from "@/lib/essay";
import type { CoachReply } from "@/lib/essay-client";
import {
  beginFeedback,
  beginPlan,
  cancelFeedback,
  cancelPlan,
  getEssay,
  getReservedDraft,
  saveFeedback,
  saveOrder,
  savePlan,
  type Essay,
} from "@/lib/essays";
import type { EducationLevel } from "@/lib/preferences";
import { isObject } from "@/lib/quiz";
import type { StudyFailure } from "@/lib/quiz-client";
import { limitReached, refusalOf, withStudyTool } from "@/lib/study-files";
import { getPlan } from "@/lib/subscriptions";

export const maxDuration = 120;

const BUSY_MESSAGE = "Sage is busy right now. Please wait a moment and try again.";
const FAILED_MESSAGE = "Something went wrong. Please try again.";

const DONE: CoachReply = { ok: true };
const failed = (error = FAILED_MESSAGE): StudyFailure => ({ code: "failed", error });
const notFound = () => failed("This essay could not be found. Reload the page.");

/** The AI's part of the essay coach. See CoachRequest. */
export async function POST(request: Request) {
  // Finish and save even if the learner's connection drops.
  const work = respond(await request.json().catch(() => null));
  after(() => work);
  const reply = await work;
  const status =
    "ok" in reply
      ? 200
      : { limit: 429, busy: 409, failed: 422, file: 422, refused: 422 }[reply.code];
  return Response.json(reply, { status });
}

async function respond(body: unknown): Promise<CoachReply> {
  try {
    const user = await getUser();
    if (!user) return failed("Please log in again to continue.");
    if (!isObject(body)) return failed();
    const [essay, profile] = await Promise.all([getEssay(body.essayId), getProfile(user.id)]);
    if (!essay) return notFound();
    const level = profile?.educationLevel ?? null;
    if (body.action === "plan") return await plan(user.id, essay, level);
    if (body.action === "order") return await order(user.id, essay, level);
    if (body.action === "feedback") return await feedback(user.id, essay, level);
    return failed();
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal) return { code: "refused", error: refusal };
    console.error("Essay coach failed:", error instanceof Error ? error.message : error);
    return failed(error instanceof ProviderError ? BUSY_MESSAGE : FAILED_MESSAGE);
  }
}

/** Runs work that was counted already. Refused texts stay counted; our own failures do not. */
async function counted<T>(
  cancel: (refund: boolean) => Promise<unknown>,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    await cancel(refusalOf(error) === null).catch((cause) => console.error(cause));
    throw error;
  }
}

async function plan(
  userId: string,
  essay: Essay,
  level: EducationLevel | null,
): Promise<CoachReply> {
  const { plan: paid } = await getPlan(userId);
  const status = await beginPlan(userId, paid, essay.id);
  if (status === "none") return notFound();
  if (status === "busy") return { code: "busy", error: BUSY_MESSAGE };
  if (status === "limit") return limitReached(paid);
  if (status === "ready") return DONE;
  return counted(
    (refund) => cancelPlan(essay.id, refund),
    async () => {
      await savePlan(essay.id, await writePlanQuestions(essay, level));
      return DONE;
    },
  );
}

async function order(
  userId: string,
  essay: Essay,
  level: EducationLevel | null,
): Promise<CoachReply> {
  const ideas = ideasFrom(essay.answers);
  if (!essay.planQuestions || ideas.length < 2) {
    return failed("Write at least two ideas first, each on its own line.");
  }
  return withStudyTool(userId, async () => {
    const parts = await orderIdeas(essay, ideas, level);
    return (await saveOrder(userId, essay.id, parts)) ? DONE : notFound();
  });
}

async function feedback(
  userId: string,
  essay: Essay,
  level: EducationLevel | null,
): Promise<CoachReply> {
  if (!canGetFeedback(essay.draft)) {
    return failed("Write a few sentences first. Then Sage has something to read.");
  }
  const { plan: paid } = await getPlan(userId);
  const begun = await beginFeedback(userId, paid, essay.id);
  if (begun.status === "none") return notFound();
  if (begun.status === "busy") return { code: "busy", error: BUSY_MESSAGE };
  if (begun.status === "limit") return limitReached(paid);
  if (begun.status === "ready") return DONE;
  return counted(
    (refund) => cancelFeedback(begun.id, refund),
    async () => {
      const task = { kind: essay.kind, ...(await getReservedDraft(begun.id)) };
      // Advice about another task says nothing about this one.
      const last = essay.reviewed?.question === task.question ? essay.reviewed : null;
      await saveFeedback(begun.id, await writeFeedback(task, last, level));
      return DONE;
    },
  );
}
