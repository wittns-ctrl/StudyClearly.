import { after } from "next/server";
import { getProfile, getUser } from "@/lib/account";
import { markWritten, writeMock } from "@/lib/ai/mock";
import { BlockedError, ProviderError } from "@/lib/ai/provider";
import { REFUSAL } from "@/lib/ai/settings";
import { findCategory } from "@/lib/categories";
import { isUuid } from "@/lib/chats";
import type { MockReply } from "@/lib/mock-client";
import { findSize, topicResults, type MockMark } from "@/lib/mock-exam";
import {
  beginMarking,
  beginMock,
  cancelMarking,
  cancelMock,
  finishMock,
  getMock,
  getMockTopics,
  saveMock,
  saveMockAnswers,
  setMockClock,
  setOwnMark,
} from "@/lib/mock-exams";
import { PLANS } from "@/lib/plans";
import { markLocally, readAnswers } from "@/lib/quiz";
import type { StudyFailure } from "@/lib/quiz-client";
import { getPlan } from "@/lib/subscriptions";

export const maxDuration = 120;

const BUSY_MESSAGE = "Sage is busy right now. Please wait a moment and try again.";
const FAILED_MESSAGE = "Something went wrong. Please try again.";

type Body = Record<string, unknown>;

const failed = (error = FAILED_MESSAGE): StudyFailure => ({ code: "failed", error });
const notFound = () => failed("This mock exam could not be found. Reload the page.");
const DONE: MockReply = { ok: true };

/** Everything a mock exam needs from the server. See MockRequest. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) return Response.json(failed(), { status: 400 });

  // Finish and save even if the learner's connection drops.
  const work = respond(body);
  after(() => work);
  const outcome = await work;
  const status = !("error" in outcome) ? 200 : { limit: 429, busy: 409 }[String(outcome.code)];
  return Response.json(outcome, { status: status ?? 422 });
}

async function respond(body: Body): Promise<MockReply> {
  try {
    const user = await getUser();
    if (!user) return failed("Please log in again to continue.");
    const { mockId } = body;
    if (!isUuid(mockId)) return failed();
    if (body.action === "create") return await create(user.id, mockId, body);
    if (body.action === "clock") {
      return (await setMockClock(user.id, mockId, body.timed === true)) ? DONE : notFound();
    }
    if (body.action === "save") return await save(user.id, mockId, body);
    if (body.action === "finish") return await finish(user.id, mockId, body);
    if (body.action === "own") {
      const { index, on } = body;
      if (!Number.isInteger(index)) return failed();
      return (await setOwnMark(user.id, mockId, Number(index), on === true)) ? DONE : notFound();
    }
    return failed();
  } catch (error) {
    if (error instanceof BlockedError) return failed(REFUSAL);
    console.error("Mock exam request failed:", error instanceof Error ? error.message : error);
    return failed(error instanceof ProviderError ? BUSY_MESSAGE : FAILED_MESSAGE);
  }
}

async function create(userId: string, mockId: string, body: Body): Promise<MockReply> {
  const category = findCategory(body.category);
  const size = findSize(body.length);
  const topicIds = Array.isArray(body.topicIds) ? [...new Set(body.topicIds as unknown[])] : [];
  if (!category || !size || !topicIds.every((id) => Number.isSafeInteger(id))) return failed();
  if (topicIds.length === 0 || topicIds.length > size.maxTopics) {
    return failed(`Choose between 1 and ${size.maxTopics} topics.`);
  }

  const [topics, { plan }, profile] = await Promise.all([
    getMockTopics(userId, topicIds as number[]),
    getPlan(userId),
    getProfile(userId),
  ]);
  if (!topics) return failed("One of these topics no longer exists. Reload the page.");
  if (topics === "refused") {
    return failed("Sage could not check the topics you typed. Leave them out, or try again later.");
  }

  const status = await beginMock(userId, plan, {
    id: mockId,
    category: category.id,
    size,
    topicIds: topicIds as number[],
  });
  if (status === "none") return failed();
  if (status === "busy") return { code: "busy", error: BUSY_MESSAGE };
  if (status === "ready") return DONE;
  if (status === "limit") {
    const left = plan === "pro" ? "" : ` of your ${PLANS[plan].questionsPerDay} daily questions`;
    return {
      code: "limit",
      error: `This exam uses ${size.cost}${left}, and you do not have enough left today. You get new ones at midnight UTC.`,
      ...(plan === "pro" ? {} : { offer: "plans" }),
    };
  }

  try {
    const level = profile?.educationLevel ?? null;
    await saveMock(mockId, await writeMock(category.label, topics, size.length, level));
    return DONE;
  } catch (error) {
    await cancelMock(mockId).catch((cause) => console.error(cause));
    throw error;
  }
}

async function save(userId: string, mockId: string, body: Body): Promise<MockReply> {
  const mock = await getMock(mockId);
  const answers = mock && readAnswers(body.answers, mock.questions);
  if (!mock) return notFound();
  if (!answers) return failed();
  // False once it is handed in, also in another tab.
  return (await saveMockAnswers(userId, mockId, answers)) ? DONE : failed();
}

async function finish(userId: string, mockId: string, body: Body): Promise<MockReply> {
  const mock = await getMock(mockId);
  if (!mock) return notFound();
  if (mock.marks) return DONE;
  const { questions } = mock;
  const answers = readAnswers(body.answers, questions);
  if (!answers) return failed();
  if (answers.every((answer) => answer === null)) {
    return failed("Answer at least one question first.");
  }
  const status = await beginMarking(userId, mockId, answers);
  if (status === "none") return notFound();
  if (status === "done") return DONE;
  if (status === "busy") return { code: "busy", error: BUSY_MESSAGE };

  try {
    const marks = answers.map((answer, index): MockMark => ({
      correct: markLocally(questions[index], answer),
      note: "",
      byAi: false,
    }));
    const written = marks.flatMap(({ correct }, index) =>
      correct === null
        ? [{ number: index + 1, question: questions[index], answer: String(answers[index]) }]
        : [],
    );
    if (body.unmarked !== true) {
      const level = (await getProfile(userId))?.educationLevel ?? null;
      for (const [number, mark] of await markWritten(written, level)) {
        if (marks[number - 1]?.correct === null) marks[number - 1] = { ...mark, byAi: true };
      }
    }
    await finishMock(mockId, answers, marks, topicResults(questions, answers, marks));
    return DONE;
  } catch (error) {
    await cancelMarking(mockId).catch((cause) => console.error(cause));
    throw error;
  }
}
