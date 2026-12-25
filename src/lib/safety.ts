import "server-only";
import { notFound } from "next/navigation";
import { requireUser, type User } from "@/lib/account";
import { call, callRepeatable } from "@/lib/answers";

// Reports, for the people in the table safety_team. They are added in the Supabase dashboard.

export const REPORT_REASONS = {
  unkind: "Unkind or bullying",
  unsafe: "Dangerous or frightening",
  private: "Private information",
  spam: "Not about studying",
  other: "Something else",
} as const;

/** Only an adult can be on the team. */
export async function isOnSafetyTeam({ id, ageGroup }: User): Promise<boolean> {
  return ageGroup === "adult" && (await call<boolean>("is_on_safety_team", { p_user_id: id }));
}

/** Everyone else sees a page that does not exist. */
export async function requireSafetyTeam(): Promise<User> {
  const user = await requireUser();
  return (await isOnSafetyTeam(user)) ? user : notFound();
}

export type Report = {
  id: string;
  reported_name: string;
  content: string;
  reason: keyof typeof REPORT_REASONS;
  details: string;
  created_at: string;
  closed_at: string | null;
  /** How often the same person was reported before. */
  earlier: number;
};

export const listReports = () => call<Report[]>("list_reports", {});
export const countOpenReports = () => call<number>("count_open_reports", {});

export function closeReport(reportId: string, isClosed: boolean) {
  return callRepeatable("close_report", { p_report_id: reportId, p_is_closed: isClosed });
}

/** Lets someone answer the age question again. False if no such account has answered it. */
export function resetAgeGroup(email: string) {
  return call<boolean>("reset_age_group", { p_email: email });
}
