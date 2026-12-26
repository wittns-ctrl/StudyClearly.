import "server-only";
import { notFound } from "next/navigation";
import { requireUser, type User } from "@/lib/account";
import { call } from "@/lib/answers";
import type { ReportReason } from "@/lib/group";
import { sendMail } from "@/lib/mail";
import { SITE_URL } from "@/lib/site-url";

// Reports, for the people in the table safety_team. They are added in the Supabase dashboard.

export function isOnSafetyTeam({ id }: User) {
  return call<boolean>("is_on_safety_team", { p_user_id: id });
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
  /** The person is still in the group, or may still teach. */
  has_person: boolean;
  /** It is about a quiz in a class. */
  about_teacher: boolean;
};

export const listReports = () => call<Report[]>("list_reports", {});
export const countOpenReports = () => call<number>("count_open_reports", {});

/** Finishes a report, and every other open one about the same thing. */
export function settleReport(reportId: string, outcome: Outcome) {
  return call<null>("settle_report", { p_report_id: reportId, p_outcome: outcome });
}

export type TeacherRequest = {
  id: string;
  name: string;
  school: string;
  email: string;
  status: "waiting" | "approved" | "refused";
  asked_at: string;
  classes: number;
};

/** Everyone who asked to teach, those who wait first. */
export const listTeachers = () => call<TeacherRequest[]>("list_teachers", {});
export const countWaitingTeachers = () => call<number>("count_waiting_teachers", {});

/** A no after a yes closes the teacher's classes. */
export function settleTeacher(teacherId: string, approves: boolean) {
  return call<null>("settle_teacher", { p_teacher_id: teacherId, p_approves: approves });
}

const TEAM_MAILS = {
  report: {
    subject: "A new report in Sage",
    text: "A learner reported something. Please look at it today.",
  },
  teacher: {
    subject: "Someone wants to teach in Sage",
    text: "A teacher asked to start classes. Check who they are before you say yes.",
  },
};

/** Says only what kind of news there is, because emails are easily read by others. */
export async function tellSafetyTeam(news: keyof typeof TEAM_MAILS): Promise<void> {
  const emails = await call<string[]>("safety_team_emails", {});
  for (const to of emails) {
    await sendMail({
      to,
      subject: TEAM_MAILS[news].subject,
      paragraphs: [TEAM_MAILS[news].text],
      link: { label: "Open the safety page", url: `${SITE_URL}/safety` },
    });
  }
}
