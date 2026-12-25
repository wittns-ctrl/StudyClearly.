"use server";

import { refresh } from "next/cache";
import { startChat } from "@/app/actions";
import { getProfile, requireUser } from "@/lib/account";
import { findCategory } from "@/lib/categories";
import { checkPlan, type PlanInput } from "@/lib/exam-plan";
import { deletePlan, getTopic, savePlan, setTaskDone, today } from "@/lib/exam-plans";

const FAILED = "Something went wrong. Please try again.";

/** Makes a plan, or changes one when `planId` is given. */
export async function savePlanAction(
  planId: string | null,
  input: PlanInput,
): Promise<{ planId: string } | { error: string }> {
  const user = await requireUser();
  const checked = checkPlan(input, today());
  if ("error" in checked) return checked;
  if (!findCategory(checked.category)) return { error: "Choose a subject." };
  try {
    const result = await savePlan(user.id, planId, checked);
    if (result.status === "ok") return { planId: result.id };
    if (result.status === "limit") {
      return { error: "You have 5 exams ahead already. Delete one to add another." };
    }
    return {
      error:
        result.status === "none" ? "This plan no longer exists." : "Add between 1 and 30 topics.",
    };
  } catch (error) {
    console.error("Could not save an exam plan:", error);
    return { error: FAILED };
  }
}

export async function deletePlanAction(planId: string): Promise<{ error?: string }> {
  const user = await requireUser();
  try {
    // Already gone is fine, too.
    await deletePlan(user.id, planId);
    return {};
  } catch (error) {
    console.error("Could not delete an exam plan:", error);
    return { error: "Could not delete the plan. Please try again." };
  }
}

export async function setTaskDoneAction(
  taskId: number,
  done: boolean,
): Promise<{ error?: string }> {
  const user = await requireUser();
  try {
    if (!Number.isSafeInteger(taskId) || !(await setTaskDone(user.id, taskId, done === true))) {
      // The page was left open overnight.
      refresh();
      return { error: "Your plan has moved on to a new day." };
    }
  } catch (error) {
    console.error("Could not tick a task:", error);
    return { error: "Could not save that. Please try again." };
  }
  refresh();
  return {};
}

/** Starts a chat about a topic. The topic's name is the question, so the answer is in its language. */
export async function learnTopicAction(
  topicId: number,
): Promise<{ chatId: string } | { error: string; upgrade?: boolean }> {
  const user = await requireUser();
  const [topic, profile] = await Promise.all([
    Number.isSafeInteger(topicId) ? getTopic(topicId) : null,
    getProfile(user.id),
  ]);
  if (!topic || !profile) return { error: FAILED };
  return startChat({
    question: topic.name,
    category: topic.category,
    preferences: {
      educationLevel: profile.educationLevel,
      learningStyles: profile.learningStyles,
      hintsFirst: false,
    },
  });
}
