"use server";

import { refresh } from "next/cache";
import { isUuid } from "@/lib/chats";
import { requireSafetyTeam, resetAgeGroup, settleReport, type Outcome } from "@/lib/safety";

export type SafetyState = { error?: string; done?: string };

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

export async function askAgeAgain(_state: SafetyState, formData: FormData): Promise<SafetyState> {
  await requireSafetyTeam();
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Type the email address of the account." };
  try {
    return (await resetAgeGroup(email))
      ? { done: "Done. Sage asks for their age again, within an hour." }
      : { error: "No account with this address has answered the age question." };
  } catch (error) {
    console.error("Could not reset an age:", error instanceof Error ? error.message : error);
    return { error: "Could not save this. Please try again." };
  }
}
