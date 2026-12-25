"use server";

import { refresh } from "next/cache";
import { answerParentRequest } from "@/lib/ages";

// No log-in here: having the link from the email is what counts.

export type AnswerState = { error?: string };

export async function answerParent(
  token: string,
  _state: AnswerState,
  formData: FormData,
): Promise<AnswerState> {
  const agrees = formData.get("answer") === "yes";
  if (agrees && formData.get("isParent") !== "on") {
    return { error: "Tick the box first, if it is true." };
  }
  try {
    if (!(await answerParentRequest(String(token), agrees))) {
      return { error: "This link has ended. Ask the learner to send a new one." };
    }
  } catch (error) {
    console.error("Could not save an answer:", error instanceof Error ? error.message : error);
    return { error: "Your answer could not be saved. Please try again." };
  }
  refresh();
  return {};
}
