"use server";

import { refresh } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { after } from "next/server";
import { requireUser } from "@/lib/account";
import { checkShared } from "@/lib/ai/shared";
import { attempt } from "@/lib/attempt";
import { isUuid } from "@/lib/chats";
import { MAX_CLASS_NAME, MAX_CLASSES, MAX_LEARNERS, MAX_SCHOOL, titleProblem } from "@/lib/class";
import {
  askToTeach,
  closeClass,
  createClass,
  getTeacherState,
  giveQuiz,
  joinClass,
  leaveClass,
  loadClass,
  readClassQuiz,
  removeLearner,
  removeQuiz,
  renewClassCode,
  reportQuiz,
} from "@/lib/classes";
import { findReason, itemText, MAX_REPORT_DETAILS, readCode, SHARES_PER_DAY } from "@/lib/group";
import { readOwn } from "@/lib/groups";
import { tellSafetyTeam } from "@/lib/safety";
import { cleanName, hasContactDetails, nameProblem } from "@/lib/shared-text";

export type ClassState = { error?: string };

const GONE = "This is not here any more. Reload the page.";
const TOO_MANY = `You are in ${MAX_CLASSES} classes, which is the most. Leave one first.`;

const tellTeam = (news: "report" | "teacher") =>
  after(() =>
    tellSafetyTeam(news).catch((error) => console.error("Could not tell the team:", error)),
  );

export async function askToTeachAction(
  _state: ClassState,
  formData: FormData,
): Promise<ClassState> {
  const user = await requireUser();
  const name = cleanName(String(formData.get("name") ?? ""));
  const school = cleanName(String(formData.get("school") ?? ""));
  const nameIsWrong = nameProblem(name);
  if (nameIsWrong) return { error: `Your name: ${nameIsWrong}` };
  const schoolIsWrong = titleProblem(school, MAX_SCHOOL);
  if (schoolIsWrong) return { error: `Your school: ${schoolIsWrong}` };
  const result = await attempt(async () => {
    const unsafe = await checkShared(`${name}\n${school}`);
    if (unsafe) return { error: unsafe };
    const isNew = !(await getTeacherState(user.id));
    if ((await askToTeach(user.id, name, school)) && isNew) tellTeam("teacher");
    return {};
  });
  refresh();
  return result;
}

export async function createClassAction(
  _state: ClassState,
  formData: FormData,
): Promise<ClassState> {
  const user = await requireUser();
  const name = cleanName(String(formData.get("name") ?? ""));
  const problem = titleProblem(name, MAX_CLASS_NAME);
  if (problem) return { error: problem };
  const made = await attempt(async () => {
    const unsafe = await checkShared(name);
    return unsafe ? { error: unsafe } : createClass(user.id, name);
  });
  if ("error" in made) return made;
  if (made.status === "limit") {
    return { error: `You have ${MAX_CLASSES} classes, which is the most. Delete one first.` };
  }
  if (made.status === "none") return { error: "The Sage team has to say yes first." };
  redirect(`/classes/${made.id}`, RedirectType.replace);
}

const JOIN_PROBLEMS = {
  none: "This code does not work. Ask your teacher for a new one.",
  name: "Someone in this class has this name already. Add a letter of your family name.",
  full: `This class is full. A class has room for ${MAX_LEARNERS} learners.`,
  limit: TOO_MANY,
};

export async function joinClassAction(_state: ClassState, formData: FormData): Promise<ClassState> {
  const user = await requireUser();
  const code = readCode(formData.get("code"));
  if (!code) return { error: JOIN_PROBLEMS.none };
  const name = cleanName(String(formData.get("name") ?? ""));
  const problem = nameProblem(name);
  if (problem) return { error: `Your name: ${problem}` };
  const joined = await attempt(async () => {
    const unsafe = await checkShared(name);
    return unsafe ? { error: unsafe } : joinClass(user.id, code, name);
  });
  if ("error" in joined) return joined;
  if (joined.status !== "ok" && joined.status !== "own") {
    return { error: JOIN_PROBLEMS[joined.status] };
  }
  redirect(`/classes/${joined.id}`, RedirectType.replace);
}

/** Runs a change that says whether it worked, then shows the newest page. */
async function change(
  ids: string[],
  work: (userId: string) => Promise<boolean | void>,
): Promise<ClassState> {
  const user = await requireUser();
  if (!ids.every(isUuid)) return { error: GONE };
  const result = await attempt(async () =>
    (await work(user.id)) === false ? { error: GONE } : {},
  );
  refresh();
  return result;
}

export async function removeLearnerAction(memberId: string): Promise<ClassState> {
  return change([memberId], (userId) => removeLearner(userId, memberId));
}

export async function renewClassCodeAction(classId: string): Promise<ClassState> {
  return change([classId], (userId) => renewClassCode(userId, classId));
}

export async function leaveClassAction(classId: string): Promise<ClassState> {
  const result = await change([classId], (userId) => leaveClass(userId, classId));
  return result.error ? result : redirect("/classes", RedirectType.replace);
}

export async function closeClassAction(classId: string): Promise<ClassState> {
  const result = await change([classId], (userId) => closeClass(userId, classId));
  return result.error ? result : redirect("/classes", RedirectType.replace);
}

export async function removeQuizAction(classId: string, quizId: string): Promise<ClassState> {
  const result = await change([classId, quizId], (userId) => removeQuiz(userId, quizId));
  return result.error ? result : redirect(`/classes/${classId}`, RedirectType.replace);
}

/** `newId` is chosen by the browser, so that giving a quiz twice makes one. */
export async function giveQuizAction(
  classId: string,
  newId: string,
  ownQuizId: string,
): Promise<ClassState> {
  const user = await requireUser();
  if (![classId, newId, ownQuizId].every(isUuid)) return { error: GONE };
  const status = await attempt(async () => {
    const [found, own] = await Promise.all([
      loadClass(user.id, classId),
      readOwn("quiz", ownQuizId),
    ]);
    if (found?.role !== "teacher" || own?.item.kind !== "quiz") return "none";
    const text = itemText(own.title, own.item);
    if (hasContactDetails(text)) {
      return { error: "This quiz has a phone number, an email address or a link in it." };
    }
    const unsafe = await checkShared(text);
    if (unsafe) return { error: unsafe };
    return giveQuiz(user.id, classId, newId, own, own.item.content.questions);
  });
  if (typeof status === "object") return status;
  if (status === "none") return { error: GONE };
  if (status === "limit") {
    return { error: `You gave ${SHARES_PER_DAY} quizzes today. You can give more tomorrow.` };
  }
  if (status === "full") return { error: "This class is full of quizzes. Remove some old ones." };
  redirect(`/classes/${classId}`, RedirectType.replace);
}

export async function reportQuizAction(
  quizId: string,
  reason: string,
  details: string,
): Promise<ClassState> {
  const user = await requireUser();
  const why = findReason(reason)?.id;
  if (!why) return { error: "Choose what is wrong." };
  if (!isUuid(quizId)) return { error: GONE };
  const status = await attempt(async () => {
    const quiz = await readClassQuiz(user.id, quizId);
    // A second tap: the report is in, and the quiz is hidden already.
    if (!quiz) return "ok";
    const { title, questions } = quiz;
    return reportQuiz(
      user.id,
      quizId,
      itemText(title, { kind: "quiz", content: { questions } }),
      why,
      String(details).replace(/\0/g, "").trim().slice(0, MAX_REPORT_DETAILS),
    );
  });
  if (typeof status === "object") return status;
  if (status === "none") return { error: GONE };
  if (status === "limit") {
    return { error: "You sent many reports today. If you are in danger, talk to an adult now." };
  }
  tellTeam("report");
  return {};
}
