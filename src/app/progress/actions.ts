"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/account";
import { DAILY_GOALS } from "@/lib/progress";
import { saveDailyGoal } from "@/lib/study-progress";

export async function setDailyGoalAction(input: number): Promise<{ error?: string }> {
  const user = await requireUser();
  const goal = DAILY_GOALS.find((option) => option === input);
  if (!goal || !(await saveDailyGoal(user.id, goal))) {
    return { error: "Could not save your goal. Please try again." };
  }
  refresh();
  return {};
}
