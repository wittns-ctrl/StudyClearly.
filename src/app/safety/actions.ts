"use server";

import { refresh } from "next/cache";
import { isUuid } from "@/lib/chats";
import { requireSafetyTeam, settleReport, type Outcome } from "@/lib/safety";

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
