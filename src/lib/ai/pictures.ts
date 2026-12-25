import "server-only";
import { isObject, parseAiJson, readText } from "@/lib/quiz";
import { provider, screen } from "./answer";
import { generate, RefusedError, screened } from "./generate";
import { ProviderError, type FilePart } from "./provider";
import {
  MODELS,
  PICTURE_DRAWING,
  PICTURE_PERSON,
  PICTURE_PLAN_SCHEMA,
  picturePlanPrompt,
  picturePrompt,
  REFUSAL,
} from "./settings";

const MAX_ANSWER_LENGTH = 6_000;
const MAX_SCENE_LENGTH = 1_200;
const MAX_ABOUT_LENGTH = 300;
/** Making a picture usually takes a few seconds. */
const TIMEOUT_MS = 40_000;

export type PicturePlan = { scene: string; about: string };

type Decision = PicturePlan | { refusal: string };

/** Checks what the AI decided. Null if it cannot be used. Exported for tests. */
export function readPlan(value: unknown): Decision | null {
  if (!isObject(value)) return null;
  if (value.kind === "drawing") return { refusal: PICTURE_DRAWING };
  if (value.kind === "person") return { refusal: PICTURE_PERSON };
  if (value.kind === "unsafe") return { refusal: REFUSAL };
  const scene = readText(value.scene, MAX_SCENE_LENGTH);
  const about = readText(value.about, MAX_ABOUT_LENGTH);
  return value.kind === "picture" && scene && about ? { scene, about } : null;
}

/**
 * Decides what the picture shows. This costs almost nothing, and it stops requests that must not
 * become a picture before one is paid for: they throw RefusedError.
 */
export async function planPicture(answer: string, wish: string): Promise<PicturePlan> {
  const plan = await screened(wish ? [wish] : [], (cancel) =>
    generate(
      picturePlanPrompt,
      JSON.stringify({ answer: answer.slice(0, MAX_ANSWER_LENGTH), wish }),
      (text) => readPlan(parseAiJson(text)),
      cancel,
      PICTURE_PLAN_SCHEMA,
    ),
  );
  if ("refusal" in plan) throw new RefusedError(plan.refusal);
  return plan;
}

/**
 * Makes the picture. One after the other, never two at once as for answers, because each one
 * costs money.
 */
export async function paintPicture(scene: string): Promise<FilePart> {
  let failure: unknown = new ProviderError("No model can make pictures");
  for (const model of MODELS.pictures) {
    try {
      return await provider.makePicture(
        model,
        picturePrompt(scene),
        AbortSignal.timeout(TIMEOUT_MS),
      );
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      console.warn("Picture attempt failed:", error.message);
      failure = error;
    }
  }
  throw failure;
}

/** Looks at the finished picture. Returns the reply to give instead of it, or null if it is fine. */
export const checkPicture = (picture: FilePart) => screen([], [picture]);
