import "server-only";
import { notFound } from "next/navigation";
import { requireUser, type User } from "@/lib/account";
import { call } from "@/lib/answers";
import type { ReportReason } from "@/lib/group";
import { sendMail } from "@/lib/mail";
import { SITE_URL } from "@/lib/site-url";

// Reports, for the people in the table safety_team. They are added in the Supabase dashboard.

/** Only an adult can be on the team. */
export async function isOnSafetyTeam({ id, ageGroup }: User): Promise<boolean> {
  return ageGroup === "adult" && (await call<boolean>("is_on_safety_team", { p_user_id: id }));
}

/** Everyone else sees a page that does not exist. */
export async function requireSafetyTeam(): Promise<User> {
  const user = await requireUser();
  return (await isOnSafetyTeam(user)) ? user : notFound();
}

export type Outcome = "fine" | "item_removed" | "person_removed";

export type Report = {
  id: string;
  reported_name: string;
  group_name: string;
  content: string;
  reason: ReportReason;
  details: string;
  created_at: string;
  closed_at: string | null;
  /** How often the same person was reported before. */
  earlier: number;
  outcome: Outcome | null;
  /** The item is still there. */
  has_item: boolean;
  /** The person is still in the group. */
  has_person: boolean;
};

export const listReports = () => call<Report[]>("list_reports", {});
export const countOpenReports = () => call<number>("count_open_reports", {});

/** Finishes a report, and every other open one about the same thing. */
export function settleReport(reportId: string, outcome: Outcome) {
  return call<null>("settle_report", { p_report_id: reportId, p_outcome: outcome });
}

/** Says only that there is a report, because emails are easily read by others. */
export async function tellSafetyTeam(): Promise<void> {
  const emails = await call<string[]>("safety_team_emails", {});
  for (const to of emails) {
    await sendMail({
      to,
      subject: "A new report in Sage",
      paragraphs: ["A learner reported something in a study group. Please look at it today."],
      link: { label: "Open the safety page", url: `${SITE_URL}/safety` },
    });
  }
}

/** Lets someone answer the age question again. False if no such account has answered it. */
export function resetAgeGroup(email: string) {
  return call<boolean>("reset_age_group", { p_email: email });
}
