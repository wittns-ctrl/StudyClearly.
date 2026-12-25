import { after } from "next/server";
import { getUser } from "@/lib/account";
import { RefusedError } from "@/lib/ai/generate";
import { checkPicture, paintPicture, planPicture } from "@/lib/ai/pictures";
import { BlockedError, ProviderError } from "@/lib/ai/provider";
import { MODELS, REFUSAL } from "@/lib/ai/settings";
import { MAX_WISH_LENGTH, type AnswerPicture, type PicturesLeft } from "@/lib/picture-client";
import { labelPicture } from "@/lib/picture-label";
import {
  beginPicture,
  cancelPicture,
  dropPicture,
  emptyPictureTrash,
  picturesLeft,
  savePicture,
} from "@/lib/pictures";
import { pictureCount, PLANS, type PlanId } from "@/lib/plans";
import { isObject } from "@/lib/quiz";
import type { StudyFailure } from "@/lib/quiz-client";
import { early } from "@/lib/study-files";
import { getPlan } from "@/lib/subscriptions";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 120;

const BUSY = "Sage cannot make pictures right now. Please wait a moment and try again.";
const FAILED = "Something went wrong. Please try again.";
const LOG_IN = "Please log in again to continue.";
const RESET = "You get new ones at midnight UTC.";

const failed = (error = FAILED): StudyFailure => ({ code: "failed", error });

/** How many pictures the learner can still make today. */
export async function GET() {
  const user = await getUser();
  if (!user) return Response.json(failed(LOG_IN), { status: 401 });
  const { plan } = await getPlan(user.id);
  return Response.json((await picturesLeft(user.id, plan)) satisfies PicturesLeft);
}

/** Makes a picture for a saved answer. See PictureRequest. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isObject(body)) return Response.json(failed(), { status: 400 });
  // Finish and save even if the learner's connection drops: the picture is paid for.
  const work = respond(body);
  after(() => work);
  const outcome = await work;
  const status = !("error" in outcome)
    ? 200
    : { limit: 429, busy: 409, failed: 422, file: 422, refused: 422 }[outcome.code];
  return Response.json(outcome, { status });
}

async function respond(
  body: Record<string, unknown>,
): Promise<{ picture: AnswerPicture } | StudyFailure> {
  try {
    const user = await getUser();
    if (!user) return failed(LOG_IN);
    const { messageId } = body;
    const wish = typeof body.wish === "string" ? body.wish.trim() : "";
    if (!Number.isSafeInteger(messageId) || wish.length > MAX_WISH_LENGTH) return failed();
    if (MODELS.pictures.length === 0) return failed(BUSY);
    return await make(user.id, messageId as number, wish);
  } catch (error) {
    if (error instanceof RefusedError) return { code: "refused", error: error.message };
    if (error instanceof BlockedError) return { code: "refused", error: REFUSAL };
    console.error("Picture request failed:", error instanceof Error ? error.message : error);
    return failed(error instanceof ProviderError ? BUSY : FAILED);
  }
}

async function make(userId: string, messageId: number, wish: string) {
  const reading = early(readAnswer(messageId));
  const { plan } = await getPlan(userId);
  const begun = await beginPicture(userId, plan, messageId);
  if (begun.status !== "ok") return notBegun(begun.status, plan);

  // Until a picture exists, a failure costs the learner nothing.
  let isMade = false;
  try {
    const answer = await reading;
    if (!answer) throw new Error("The answer is gone");
    const { scene, about } = await planPicture(answer, wish);
    const picture = await paintPicture(scene);
    isMade = true;
    const refusal = await checkPicture(picture);
    if (refusal) throw new RefusedError(refusal);
    const jpeg = await labelPicture(Buffer.from(picture.data, "base64"));
    if (!(await savePicture(begun, about, jpeg))) return failed("This chat was deleted.");
    return { picture: { id: begun.id, about } };
  } catch (error) {
    const isRefused = isMade && error instanceof RefusedError;
    // A picture that was paid for but refused stays counted; our own failures never do.
    const undo = isRefused ? dropPicture(begun.id) : cancelPicture(begun.id, isMade);
    await undo.catch((cause) => console.error(cause));
    throw error;
  } finally {
    after(emptyPictureTrash);
  }
}

function notBegun(status: "busy" | "limit" | "tries" | "full" | "none", plan: PlanId) {
  const limit = (error: string, offer?: "plans"): StudyFailure => ({
    code: "limit",
    error,
    ...(offer && { offer }),
  });
  switch (status) {
    case "none":
      return failed("This answer could not be found. Reload the page.");
    case "busy":
      return failed("Another picture is being made. Please wait until it is ready.");
    case "limit":
      return limit(
        `You have made your ${pictureCount(PLANS[plan].picturesPerDay)} for today. ${RESET}`,
        plan === "pro" ? undefined : "plans",
      );
    case "tries":
      return limit("You have tried many pictures today. Please try again tomorrow.");
    case "full":
      return limit("All of Sage's pictures for today have been made. Please try again tomorrow.");
  }
}

/** Row level security hides the answers of others. */
async function readAnswer(messageId: number): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("messages")
    .select("content")
    .eq("id", messageId)
    .eq("role", "assistant")
    .maybeSingle();
  return data?.content ?? null;
}
