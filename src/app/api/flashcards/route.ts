import { after } from "next/server";
import { getProfile, getUser } from "@/lib/account";
import { writeCards, writeFileCards } from "@/lib/ai/flashcards";
import { BlockedError, ProviderError } from "@/lib/ai/provider";
import { REFUSAL } from "@/lib/ai/settings";
import type { CardResults } from "@/lib/card-client";
import {
  beginCards,
  beginFileCards,
  cancelCards,
  getCard,
  saveCards,
  saveReview,
} from "@/lib/cards";
import { findCategory } from "@/lib/categories";
import { getChat, isUuid } from "@/lib/chats";
import { findRating, nextReview } from "@/lib/flashcards";
import { canStudy } from "@/lib/note";
import { beginNoteCards, getNote } from "@/lib/notes";
import type { StudyFailure } from "@/lib/quiz-client";
import {
  early,
  fileLost,
  limitReached,
  NOTE_TOO_SHORT,
  withFile,
  withNote,
} from "@/lib/study-files";
import { topicNames } from "@/lib/study-progress";
import { getPlan } from "@/lib/subscriptions";
import { readUpload } from "@/lib/uploads";

export const maxDuration = 120;

const BUSY_MESSAGE = "Sage is busy right now. Please wait a moment and try again.";
const FAILED_MESSAGE = "Something went wrong. Please try again.";

type Body = Record<string, unknown>;

const failed = (error = FAILED_MESSAGE): StudyFailure => ({ code: "failed", error });

/** Makes flashcards from a chat, a file or a note, and saves reviews. See CardRequest. */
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

async function respond(body: Body): Promise<CardResults[keyof CardResults] | StudyFailure> {
  try {
    const user = await getUser();
    if (!user) return failed("Please log in again to continue.");
    if (body.action === "make") return await make(user.id, body);
    if (body.action === "review") return await review(user.id, body);
    return failed();
  } catch (error) {
    if (error instanceof BlockedError) return failed(REFUSAL);
    console.error("Flashcard request failed:", error instanceof Error ? error.message : error);
    return failed(error instanceof ProviderError ? BUSY_MESSAGE : FAILED_MESSAGE);
  }
}

async function make(userId: string, body: Body): Promise<CardResults["make"] | StudyFailure> {
  if (body.uploadId !== undefined) return makeFromFile(userId, body);
  if (body.noteId !== undefined) return makeFromNote(userId, body.noteId);
  const { chatId } = body;
  // getChat returns only the user's own chats.
  const [chat, { plan }] = await Promise.all([
    typeof chatId === "string" ? getChat(chatId) : null,
    getPlan(userId),
  ]);
  if (!chat) return failed("This chat could not be found. Reload the page.");

  const category = findCategory(chat.category)?.id ?? "general";
  const names = early(topicNames(userId, category));
  const begun = await beginCards(userId, plan, chat.id);
  if (begun.status === "none") return failed("Ask a question first, then make cards from it.");
  if (begun.status === "busy") return { code: "busy", error: BUSY_MESSAGE };
  if (begun.status === "limit") return limitReached(plan);
  if (begun.status === "ready") return { topicId: begun.topic, count: null };

  try {
    // Refusals have no links, and nothing to learn.
    const answers = chat.messages
      .filter(({ id, role, links }) => role === "assistant" && links.length > 0 && id > begun.after)
      .map(({ content }) => content);
    const { topic, cards } = await writeCards(
      answers,
      chat.preferences.educationLevel,
      await names,
    );
    return { topicId: await saveCards(begun.id, category, topic, cards), count: cards.length };
  } catch (error) {
    await cancelCards(begun.id).catch((cause) => console.error(cause));
    throw error;
  }
}

async function makeFromFile(
  userId: string,
  { uploadId, category: chosen }: Body,
): Promise<CardResults["make"] | StudyFailure> {
  const category = findCategory(chosen)?.id;
  if (!isUuid(uploadId) || !category) return failed();
  const [{ plan }, profile] = await Promise.all([getPlan(userId), getProfile(userId)]);
  const reading = early(readUpload(userId, uploadId));
  const names = early(topicNames(userId, category));
  const begun = await beginFileCards(userId, plan, uploadId);
  if (begun.status === "none") return fileLost();
  if (begun.status === "busy") return { code: "busy", error: BUSY_MESSAGE };
  if (begun.status === "limit") return limitReached(plan);
  if (begun.status === "ready") return { topicId: begun.topic, count: null };

  return withFile(
    userId,
    uploadId,
    reading,
    () => cancelCards(begun.id),
    async (attachment) => {
      const { topic, cards } = await writeFileCards(
        attachment,
        profile?.educationLevel ?? null,
        await names,
      );
      return { topicId: await saveCards(begun.id, category, topic, cards), count: cards.length };
    },
  );
}

async function makeFromNote(
  userId: string,
  noteId: unknown,
): Promise<CardResults["make"] | StudyFailure> {
  const [note, { plan }, profile] = await Promise.all([
    getNote(noteId),
    getPlan(userId),
    getProfile(userId),
  ]);
  if (!note) return failed("This note could not be found. Reload the page.");
  if (!canStudy(note.content)) return NOTE_TOO_SHORT;
  const { category } = note;
  const names = early(topicNames(userId, category));
  const begun = await beginNoteCards(userId, plan, note.id);
  if (begun.status === "none") return failed("This note could not be found. Reload the page.");
  if (begun.status === "busy") return { code: "busy", error: BUSY_MESSAGE };
  if (begun.status === "limit") return limitReached(plan);
  if (begun.status === "ready") return { topicId: begun.topic, count: null };

  return withNote(
    userId,
    note,
    () => cancelCards(begun.id),
    async (attachment) => {
      const { topic, cards } = await writeFileCards(
        attachment,
        profile?.educationLevel ?? null,
        await names,
      );
      return { topicId: await saveCards(begun.id, category, topic, cards), count: cards.length };
    },
  );
}

/** The server works out the next date itself, from the saved card. */
async function review(userId: string, body: Body): Promise<CardResults["review"] | StudyFailure> {
  const { cardId, reviews } = body;
  const rating = findRating(body.rating)?.id;
  if (!Number.isSafeInteger(cardId) || !Number.isSafeInteger(reviews) || !rating) return failed();
  const card = await getCard(cardId as number);
  // Deleted on another device, so there is nothing left to save.
  if (!card || card.reviews > (reviews as number)) return { saved: true };
  const next = nextReview(card, rating);
  const saved = await saveReview(userId, card.id, reviews as number, rating, next);
  return saved ? { saved: true } : failed();
}
