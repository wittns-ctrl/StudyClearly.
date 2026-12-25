import { after } from "next/server";
import { getProfile, getUser } from "@/lib/account";
import { BlockedError, ProviderError } from "@/lib/ai/provider";
import { RefusedError } from "@/lib/ai/generate";
import { explainMistakes, markShortAnswer, writeFileQuiz, writeQuiz } from "@/lib/ai/quiz";
import { REFUSAL } from "@/lib/ai/settings";
import { beginGuestAnswer, refundGuestQuestion } from "@/lib/answers";
import { findCategory } from "@/lib/categories";
import { isUuid } from "@/lib/chats";
import { copyClassQuiz } from "@/lib/classes";
import { getGuestId, getNetworkHash } from "@/lib/guest";
import { copyGroupItem, GROUPS_OPEN } from "@/lib/groups";
import { canStudy } from "@/lib/note";
import { beginNoteQuiz, getNote } from "@/lib/notes";
import { toPreferences, type Preferences } from "@/lib/preferences";
import {
  markLocally,
  MAX_SHORT_ANSWER_LENGTH,
  QUIZ_LENGTH,
  readAnswers,
  readQuestion,
  scoreOf,
} from "@/lib/quiz";
import type { StudyFailure, QuizResults } from "@/lib/quiz-client";
import {
  beginFileQuiz,
  beginQuiz,
  cancelQuiz,
  finishQuiz,
  getAnswer,
  getAttempt,
  getQuiz,
  saveQuiz,
  saveQuizMark,
  saveQuizReview,
} from "@/lib/quizzes";
import {
  early,
  fileLost,
  limitReached,
  NOTE_TOO_SHORT,
  withFile,
  withNote,
  withStudyTool,
} from "@/lib/study-files";
import { topicNames } from "@/lib/study-progress";
import { getPlan } from "@/lib/subscriptions";
import { readUpload } from "@/lib/uploads";

export const maxDuration = 120;

const BUSY_MESSAGE = "Sage is busy right now. Please wait a moment and try again.";
const FAILED_MESSAGE = "Something went wrong. Please try again.";
const MAX_ANSWER_LENGTH = 20_000;

type Body = Record<string, unknown>;
type Outcome = QuizResults[keyof QuizResults] | StudyFailure;

const failed = (error = FAILED_MESSAGE): StudyFailure => ({ code: "failed", error });
const notFound = () => failed("This quiz could not be found. Reload the page.");

/** Everything a quiz needs from the server. See QuizRequest. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) return Response.json(failed(), { status: 400 });

  // Finish and save even if the learner's connection drops.
  const work = respond(body);
  after(() => work);
  const outcome = await work;
  const status = !("error" in outcome)
    ? 200
    : { limit: 429, busy: 409, failed: 422, file: 422, refused: 422 }[outcome.code];
  return Response.json(outcome, { status });
}

async function respond(body: Body): Promise<Outcome> {
  try {
    const user = await getUser();
    if (body.guest) {
      return user
        ? failed("You are logged in now. Reload the page to continue.")
        : await respondToGuest(body);
    }
    if (!user) return failed("Please log in again to continue.");
    if (body.action === "start") return await start(user.id, body);
    if (body.action === "mark") return await mark(user.id, body);
    if (body.action === "finish") return await finish(user.id, body);
    if (body.action === "review") return await review(user.id, body);
    return failed();
  } catch (error) {
    if (error instanceof RefusedError) return failed(error.message);
    if (error instanceof BlockedError) return failed(REFUSAL);
    console.error("Quiz request failed:", error instanceof Error ? error.message : error);
    return failed(error instanceof ProviderError ? BUSY_MESSAGE : FAILED_MESSAGE);
  }
}

async function openQuiz(quizId: unknown): Promise<QuizResults["start"] | StudyFailure> {
  const saved = await getQuiz(quizId);
  if (!saved) return notFound();
  const { id, topic, questions } = saved;
  return { quiz: { id, topic, questions }, questionsLeft: null };
}

async function start(userId: string, body: Body): Promise<QuizResults["start"] | StudyFailure> {
  // From the progress map: a quiz that exists already, which is free.
  if (body.quizId !== undefined) return openQuiz(body.quizId);
  if (body.uploadId !== undefined) return startFromFile(userId, body);
  if (body.noteId !== undefined) return startFromNote(userId, body.noteId);
  if (body.groupItemId !== undefined) return startFromGroup(userId, body.groupItemId);
  if (body.classQuizId !== undefined) return startFromClass(userId, body.classQuizId);
  const { messageId } = body;
  if (typeof messageId !== "number" || !Number.isSafeInteger(messageId)) return failed();
  const [answer, { plan }] = await Promise.all([getAnswer(messageId), getPlan(userId)]);
  if (!answer) return failed("This answer could not be found. Reload the page.");

  const names = early(topicNames(userId, answer.category));
  const begun = await beginQuiz(userId, plan, messageId);
  if (begun.status === "none") return failed("This answer could not be found. Reload the page.");
  if (begun.status === "busy") return { code: "busy", error: BUSY_MESSAGE };
  if (begun.status === "limit") return limitReached(plan);
  if (begun.status === "ready") return openQuiz(begun.id);

  try {
    const { topic, questions } = await writeQuiz(answer.content, answer.level, false, await names);
    await saveQuiz(begun.id, answer.category, topic, questions);
    return { quiz: { id: begun.id, topic, questions }, questionsLeft: null };
  } catch (error) {
    await cancelQuiz(begun.id).catch((cause) => console.error(cause));
    throw error;
  }
}

/** Free: the quiz was counted when it was made. */
async function startFromGroup(userId: string, itemId: unknown) {
  const copy = GROUPS_OPEN && isUuid(itemId) ? await copyGroupItem(userId, itemId) : null;
  return copy?.status === "ok"
    ? openQuiz(copy.id)
    : failed("This quiz is not in the group any more. Reload the page.");
}

/** Free for learners: the teacher's question paid for it. */
async function startFromClass(userId: string, quizId: unknown) {
  const copy = isUuid(quizId) ? await copyClassQuiz(userId, quizId) : null;
  return copy ? openQuiz(copy) : failed("This quiz is not in the class any more. Reload the page.");
}

async function startFromFile(
  userId: string,
  { uploadId, category: chosen }: Body,
): Promise<QuizResults["start"] | StudyFailure> {
  const category = findCategory(chosen)?.id;
  if (!isUuid(uploadId) || !category) return failed();
  const [{ plan }, level] = await Promise.all([getPlan(userId), accountLevel(userId)]);
  const reading = early(readUpload(userId, uploadId));
  const names = early(topicNames(userId, category));
  const begun = await beginFileQuiz(userId, plan, uploadId);
  if (begun.status === "none") return fileLost();
  if (begun.status === "busy") return { code: "busy", error: BUSY_MESSAGE };
  if (begun.status === "limit") return limitReached(plan);
  if (begun.status === "ready") return openQuiz(begun.id);

  return withFile(
    userId,
    uploadId,
    reading,
    () => cancelQuiz(begun.id),
    async (attachment) => {
      const { topic, questions } = await writeFileQuiz(attachment, level, await names);
      await saveQuiz(begun.id, category, topic, questions);
      return { quiz: { id: begun.id, topic, questions }, questionsLeft: null };
    },
  );
}

async function startFromNote(
  userId: string,
  noteId: unknown,
): Promise<QuizResults["start"] | StudyFailure> {
  const [note, { plan }, level] = await Promise.all([
    getNote(noteId),
    getPlan(userId),
    accountLevel(userId),
  ]);
  if (!note) return failed("This note could not be found. Reload the page.");
  if (!canStudy(note.content)) return NOTE_TOO_SHORT;
  const names = early(topicNames(userId, note.category));
  const begun = await beginNoteQuiz(userId, plan, note.id);
  if (begun.status === "none") return failed("This note could not be found. Reload the page.");
  if (begun.status === "busy") return { code: "busy", error: BUSY_MESSAGE };
  if (begun.status === "limit") return limitReached(plan);
  if (begun.status === "ready") return openQuiz(begun.id);

  return withNote(
    userId,
    note,
    () => cancelQuiz(begun.id),
    async (attachment) => {
      const { topic, questions } = await writeFileQuiz(attachment, level, await names);
      await saveQuiz(begun.id, note.category, topic, questions);
      return { quiz: { id: begun.id, topic, questions }, questionsLeft: null };
    },
  );
}

/** Quizzes from a file or a note, or whose chat was deleted, use the level in the account. */
const accountLevel = async (userId: string) => (await getProfile(userId))?.educationLevel ?? null;

const readTyped = (value: unknown) =>
  typeof value === "string" && value.trim() && value.length <= MAX_SHORT_ANSWER_LENGTH
    ? value
    : null;

async function mark(userId: string, body: Body): Promise<QuizResults["mark"] | StudyFailure> {
  const { attemptId, index } = body;
  const answer = readTyped(body.answer);
  const quiz = await getQuiz(body.quizId);
  const question = quiz?.questions[Number(index)];
  if (!quiz || !question) return notFound();
  if (question.type !== "short" || !answer || !isUuid(attemptId)) return failed();
  if (markLocally(question, answer)) return { correct: true, note: "" };

  return withStudyTool(userId, async () => {
    const result = await markShortAnswer(
      question,
      answer,
      quiz.level ?? (await accountLevel(userId)),
      false,
    );
    const saved = await saveQuizMark(userId, quiz.id, attemptId, Number(index), {
      answer,
      ...result,
    });
    return saved ? result : failed();
  });
}

/** Marks the whole attempt again from what is stored, so the browser cannot choose its score. */
async function finish(userId: string, body: Body): Promise<QuizResults["finish"] | StudyFailure> {
  const { attemptId } = body;
  const quiz = await getQuiz(body.quizId);
  if (!quiz) return notFound();
  const answers = readAnswers(body.answers, quiz.questions);
  if (!answers || !isUuid(attemptId)) return failed();

  const marks = (await getAttempt(quiz.id, attemptId))?.marks ?? {};
  const marked = answers.map((answer, index) => {
    const stored = marks[index];
    const correct =
      markLocally(quiz.questions[index], answer) ??
      (stored?.answer === answer ? stored.correct : null);
    return { answer, correct };
  });
  const result = scoreOf(marked);
  return (await finishQuiz(userId, quiz.id, attemptId, marked, result)) ? result : failed();
}

async function review(userId: string, body: Body): Promise<QuizResults["review"] | StudyFailure> {
  const { attemptId } = body;
  const quiz = isUuid(attemptId) ? await getQuiz(body.quizId) : null;
  const attempt = quiz && (await getAttempt(quiz.id, attemptId as string));
  if (!quiz || !attempt?.answers) return notFound();
  if (attempt.review) return { review: attempt.review };
  const mistakes = attempt.answers.flatMap(({ answer, correct }, index) =>
    correct === false ? [{ question: quiz.questions[index], answer }] : [],
  );
  if (mistakes.length === 0) return failed();

  return withStudyTool(userId, async () => {
    const text = await explainMistakes(mistakes, quiz.level ?? (await accountLevel(userId)), false);
    await saveQuizReview(userId, attemptId as string, text);
    return { review: text };
  });
}

// Guests' quizzes are not saved, so their browser sends everything back. None of it is trusted:
// it is checked for form here, and screened before the AI's reply is shown.
async function respondToGuest(body: Body): Promise<Outcome> {
  const chosen = body.preferences as Record<string, unknown> | null | undefined;
  const preferences = toPreferences(chosen?.educationLevel, chosen?.learningStyles);
  if (!preferences) return failed();
  if (body.action === "start") return startForGuest(body, preferences);
  if (body.action === "mark") {
    const question = readQuestion(body.question);
    const answer = readTyped(body.answer);
    if (question?.type !== "short" || !answer) return failed();
    if (markLocally(question, answer)) return { correct: true, note: "" };
    return (
      (await countForGuest(true)).failure ??
      markShortAnswer(question, answer, preferences.educationLevel, true)
    );
  }
  if (body.action === "review") {
    const mistakes = readMistakes(body.mistakes);
    if (!mistakes) return failed();
    const { failure } = await countForGuest(true);
    if (failure) return failure;
    return { review: await explainMistakes(mistakes, preferences.educationLevel, true) };
  }
  return failed();
}

async function startForGuest(
  body: Body,
  preferences: Preferences,
): Promise<QuizResults["start"] | StudyFailure> {
  const { answer } = body;
  if (!findCategory(body.category) || typeof answer !== "string") return failed();
  if (!answer.trim() || answer.length > MAX_ANSWER_LENGTH) return failed();
  const { failure, left } = await countForGuest(false);
  if (failure) return failure;
  try {
    const quiz = await writeQuiz(answer, preferences.educationLevel, true);
    return { quiz: { id: null, ...quiz }, questionsLeft: left };
  } catch (error) {
    if (!(error instanceof RefusedError)) await refundGuestQuestion(await getGuestId());
    throw error;
  }
}

/** A new quiz counts as a guest question; marking and explaining count like quick fixes. */
async function countForGuest(
  isQuickFix: boolean,
): Promise<{ failure?: StudyFailure; left: number }> {
  const { status, left } = await beginGuestAnswer(
    await getGuestId(),
    await getNetworkHash(),
    isQuickFix,
  );
  if (status === "ok") return { left };
  const error =
    status === "guest" && !isQuickFix
      ? "You have used your 3 guest questions. A quiz counts as one."
      : "Guest questions are used up for today.";
  return { left, failure: { code: "limit", error, offer: "signup" } };
}

function readMistakes(value: unknown) {
  if (!Array.isArray(value) || value.length === 0 || value.length > QUIZ_LENGTH) return null;
  const mistakes = value.map((item) => {
    const question = readQuestion(item?.question);
    const answers = question && readAnswers([item.answer], [question]);
    return question && answers ? { question, answer: answers[0] } : null;
  });
  return mistakes.every((mistake) => mistake !== null) ? mistakes : null;
}
