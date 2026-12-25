"use server";

import { refresh } from "next/cache";
import { attempt } from "@/lib/attempt";
import { isUuid } from "@/lib/chats";
import { requireSafetyTeam, settleReport, settleTeacher, type Outcome } from "@/lib/safety";

export type SafetyState = { error?: string };

const OUTCOMES: Outcome[] = ["fine", "item_removed", "person_removed"];

export async function settleReportAction(reportId: string, outcome: Outcome): Promise<SafetyState> {
  await requireSafetyTeam();
  if (!isUuid(reportId) || !OUTCOMES.includes(outcome)) {
    return { error: "This report could not be found." };
  }
  try {
    await settleReport(reportId, outcome);
  } catch (error) {
    console.error("Could not change a report:", error instanceof Error ? error.message : error);
    return { error: "Could not save this. Please try again." };
  }
  refresh();
  return {};
}

export async function settleTeacherAction(
  teacherId: string,
  approves: boolean,
): Promise<SafetyState> {
  await requireSafetyTeam();
  if (!isUuid(teacherId)) return { error: "This teacher could not be found." };
  const result = await attempt(() => settleTeacher(teacherId, approves === true));
  refresh();
  return result ?? {};
}
