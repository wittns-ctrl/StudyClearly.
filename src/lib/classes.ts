import "server-only";
import { call, callRepeatable } from "@/lib/answers";
import {
  MAX_CLASS_QUIZZES,
  MAX_CLASSES,
  MAX_LEARNERS,
  readResult,
  type ClassLearner,
} from "@/lib/class";
import { SHARES_PER_DAY, type ReportReason } from "@/lib/group";
import { newCode, type Shareable } from "@/lib/groups";
import { readQuestions, type QuizQuestion } from "@/lib/quiz";

// Classes. Nobody can read the tables; everything goes through database functions that need the
// secret key and check who is asking. See 20270116090000_classes.sql.

export type TeacherState = {
  status: "waiting" | "approved" | "refused";
  name: string;
  school: string;
} | null;
export const getTeacherState = (userId: string) =>
  call<TeacherState>("teacher_state", { p_user_id: userId });

/** False once the team has answered. */
export const askToTeach = (userId: string, name: string, school: string) =>
  call<boolean>("ask_to_teach", { p_user_id: userId, p_name: name, p_school: school });

export type ClassSummary = {
  id: string;
  name: string;
  teacher: string;
  /** The user teaches it. */
  is_mine: boolean;
  /** Null for learners. */
  learners: number | null;
  quizzes: number;
  /** Quizzes that a learner has not finished yet. */
  to_do: number;
};
export const listClasses = (userId: string) =>
  call<ClassSummary[]>("list_classes", { p_user_id: userId });

type ClassBase = { id: string; name: string; teacher: string; school: string };
export type LearnerClass = ClassBase & {
  role: "learner";
  myName: string;
  quizzes: {
    id: string;
    title: string;
    createdAt: string;
    result: { score: number; total: number } | null;
  }[];
};
export type TeacherClass = ClassBase & {
  role: "teacher";
  /** Null when it has ended. */
  code: string | null;
  codeUntil: string | null;
  learners: { id: string; name: string }[];
  quizzes: { id: string; title: string; createdAt: string; finished: number }[];
};

/** Null for someone who is not in the class. */
export const loadClass = (userId: string, classId: string) =>
  call<LearnerClass | TeacherClass | null>("load_class", {
    p_user_id: userId,
    p_class_id: classId,
  });

export type ClassResults = {
  id: string;
  classId: string;
  class: string;
  title: string;
  questions: QuizQuestion[];
  learners: ClassLearner[];
};

/** For the teacher of the class only. */
export async function loadResults(userId: string, quizId: string): Promise<ClassResults | null> {
  const data = await call<
    | (Omit<ClassResults, "questions" | "learners"> & {
        questions: unknown;
        learners: { id: string; name: string; result: unknown }[];
      })
    | null
  >("load_class_results", { p_user_id: userId, p_quiz_id: quizId });
  const questions = readQuestions(data?.questions);
  if (!data || !questions) return null;
  return {
    ...data,
    questions,
    learners: data.learners.map(({ id, name, result }) => ({
      id,
      name,
      result: readResult(result, questions),
    })),
  };
}

export function createClass(userId: string, name: string) {
  return call<{ status: "ok"; id: string } | { status: "limit" } | { status: "none" }>(
    "create_class",
    { p_user_id: userId, p_name: name, p_code: newCode(), p_limit: MAX_CLASSES },
  );
}

/** Whose class a code is for, or null if it does not work. */
export const findClass = (code: string) =>
  call<Omit<ClassBase, "id"> | null>("class_by_code", { p_code: code });

export function joinClass(userId: string, code: string, name: string) {
  return call<
    { status: "ok" | "own"; id: string } | { status: "none" | "name" | "full" | "limit" }
  >("join_class", {
    p_user_id: userId,
    p_code: code,
    p_name: name,
    p_max_learners: MAX_LEARNERS,
    p_limit: MAX_CLASSES,
  });
}

export const leaveClass = (userId: string, classId: string) =>
  callRepeatable("leave_class", { p_user_id: userId, p_class_id: classId });

export const removeLearner = (userId: string, memberId: string) =>
  call<boolean>("remove_class_member", { p_user_id: userId, p_member_id: memberId });

export const closeClass = (userId: string, classId: string) =>
  call<boolean>("close_class", { p_user_id: userId, p_class_id: classId });

export const renewClassCode = (userId: string, classId: string) =>
  call<boolean>("renew_class_code", {
    p_user_id: userId,
    p_class_id: classId,
    p_code: newCode(),
  });

/** `quizId` is chosen by the browser, so that giving it twice makes one. */
export function giveQuiz(
  userId: string,
  classId: string,
  quizId: string,
  { title, category }: Shareable,
  questions: QuizQuestion[],
) {
  return call<"ok" | "limit" | "full" | "none">("give_class_quiz", {
    p_user_id: userId,
    p_class_id: classId,
    p_quiz_id: quizId,
    p_category: category,
    p_title: title,
    p_questions: questions,
    p_day_limit: SHARES_PER_DAY,
    p_max_quizzes: MAX_CLASS_QUIZZES,
  });
}

export const removeQuiz = (userId: string, quizId: string) =>
  call<boolean>("remove_class_quiz", { p_user_id: userId, p_quiz_id: quizId });

/** The learner's own copy, to take. Null if they may not have it. */
export const copyClassQuiz = (userId: string, quizId: string) =>
  call<string | null>("copy_class_quiz", { p_user_id: userId, p_quiz_id: quizId });

/** The words of a quiz, for a report. */
export async function readClassQuiz(userId: string, quizId: string) {
  const data = await call<{ title: string; questions: unknown } | null>("load_class_quiz", {
    p_user_id: userId,
    p_quiz_id: quizId,
  });
  const questions = readQuestions(data?.questions);
  return data && questions && { title: data.title, questions };
}

export function reportQuiz(
  userId: string,
  quizId: string,
  content: string,
  reason: ReportReason,
  details: string,
) {
  return call<"ok" | "limit" | "none">("report_class_quiz", {
    p_reporter_id: userId,
    p_quiz_id: quizId,
    p_content: content,
    p_reason: reason,
    p_details: details,
  });
}
