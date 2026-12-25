import { getUser } from "@/lib/account";
import { getDeck } from "@/lib/cards";
import { findCategory } from "@/lib/categories";
import { getChat, type Message } from "@/lib/chats";
import { getEssay } from "@/lib/essays";
import { openPlan, today } from "@/lib/exam-plans";
import { toCsv } from "@/lib/files/csv";
import {
  answerFile,
  chatFile,
  essayFile,
  fileName,
  noteFile,
  planFile,
  quizFile,
  type StudyFile,
} from "@/lib/files/documents";
import { drawDiagrams } from "@/lib/files/drawings";
import { toPdf, toPreview } from "@/lib/files/pdf";
import type { FilePreview } from "@/lib/files/request";
import { plainText } from "@/lib/files/plain";
import { toWord } from "@/lib/files/word";
import { getNote } from "@/lib/notes";
import { findQuickFix } from "@/lib/quick-fixes";
import { isObject, readQuestions, readText } from "@/lib/quiz";
import { getQuiz } from "@/lib/quizzes";

// Makes files for learners, without the AI, so they are free. See FileRequest.

const NOT_FOUND = "This could not be found. Reload the page and try again.";
const FAILED = "Your file could not be made. Please try again.";
/** Supabase returns no more at once. The newest are kept. */
const MAX_CARDS = 1_000;
const PREVIEW_CARDS = 5;
/** A guest's browser sends the text itself, so it has a limit. */
const MAX_GUEST_BODY = 200_000;
const MAX_GUEST_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 20_000;

const TYPES = {
  pdf: { ending: "pdf", type: "application/pdf" },
  word: {
    ending: "docx",
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
} as const;

type Source = Record<string, unknown>;

const refuse = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request) {
  try {
    const raw = await request.text();
    const body: unknown = raw.length <= MAX_GUEST_BODY ? parse(raw) : null;
    if (!isObject(body) || !isObject(body.source)) return refuse(400, FAILED);
    const { source, format } = body;
    const preview = body.preview === true;

    if (source.type === "cards") {
      return format === "csv" ? await cards(source, preview) : refuse(400, FAILED);
    }
    if (format !== "pdf" && format !== "word") return refuse(400, FAILED);
    const withAnswers = body.answers === true;
    const found = await findFile(source, withAnswers);
    if (!found) return refuse(404, NOT_FOUND);
    const file = await drawDiagrams(found);

    const { ending, type } = TYPES[format];
    const isQuiz = source.type === "quiz" || source.type === "guest-quiz";
    const name = fileName(file.title, ending, isQuiz && withAnswers ? "with answers" : "");
    if (preview) return Response.json({ name, ...toPreview(file) } satisfies FilePreview);
    return attachment(format === "pdf" ? toPdf(file) : await toWord(file), name, type);
  } catch (error) {
    console.error("Could not make a file:", error);
    return refuse(500, FAILED);
  }
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const attachment = (content: Buffer | string, name: string, type: string) =>
  new Response(typeof content === "string" ? content : new Uint8Array(content), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });

/** Everything here reads through row level security, so only the user's own things are found. */
async function findFile(source: Source, withAnswers: boolean): Promise<StudyFile | null> {
  const day = today();
  if (source.type === "guest-chat") return guestChat(source, day);
  if (source.type === "guest-quiz") {
    const topic = readText(source.topic);
    const questions = readQuestions(source.questions);
    return topic && questions ? quizFile({ topic, questions }, null, day, withAnswers) : null;
  }

  const user = await getUser();
  if (!user) return null;
  if (source.type === "chat" || source.type === "answer") {
    const chat = typeof source.chatId === "string" ? await getChat(source.chatId) : null;
    if (!chat) return null;
    return source.type === "chat"
      ? chatFile({ ...chat, day })
      : answerFile({ ...chat, day }, Number(source.messageId));
  }
  if (source.type === "quiz") {
    const quiz = await getQuiz(source.quizId);
    return quiz && quizFile(quiz, null, day, withAnswers);
  }
  if (source.type === "plan") {
    const plan = await openPlan(user.id, source.planId);
    return plan && planFile(plan, day);
  }
  if (source.type === "note") {
    const note = await getNote(source.noteId);
    return note && noteFile(note, day);
  }
  if (source.type === "essay") {
    const essay = await getEssay(source.essayId);
    return essay && essayFile(essay, day);
  }
  return null;
}

function guestChat({ messages, messageId, category }: Source, day: string): StudyFile | null {
  if (!Array.isArray(messages) || messages.length > MAX_GUEST_MESSAGES) return null;
  const read: Message[] = [];
  for (const [index, message] of messages.entries()) {
    if (!isObject(message)) return null;
    const content = readText(message.content, MAX_MESSAGE_LENGTH);
    if (!content) return null;
    read.push({
      id: index,
      role: message.role === "assistant" ? "assistant" : "user",
      content,
      sourceId: typeof message.sourceId === "number" ? message.sourceId : null,
      quickFix: findQuickFix(message.quickFix)?.id ?? null,
      // Only the team's trusted links are written into the file.
      links: (Array.isArray(message.links) ? message.links : []).map(String).slice(0, 3),
      hint: [1, 2, 3].find((hint) => hint === message.hint) ?? null,
      kind: message.kind === "code_error" ? "code_error" : null,
    });
  }
  if (!read.some(({ role }) => role === "assistant")) return null;
  const chat = {
    title: "Guest chat",
    category: findCategory(category)?.id ?? "general",
    messages: read,
    day,
  };
  return messageId === null ? chatFile(chat) : answerFile(chat, Number(messageId));
}

async function cards(source: Source, preview: boolean) {
  const id = Number(source.topicId);
  const user = await getUser();
  const deck = user && Number.isSafeInteger(id) ? await getDeck(id, MAX_CARDS) : null;
  if (!deck || deck.cards.length === 0) return refuse(404, NOT_FOUND);
  const name = fileName(`Flashcards ${deck.name}`, "csv");
  // The oldest first, as they were made.
  const all = deck.cards.toReversed().map(({ front, back }) => ({
    front: plainText(front),
    back: plainText(back),
  }));
  if (preview) {
    return Response.json({
      name,
      count: all.length,
      cards: all.slice(0, PREVIEW_CARDS),
    } satisfies FilePreview);
  }
  return attachment(toCsv(all), name, "text/csv; charset=utf-8");
}
