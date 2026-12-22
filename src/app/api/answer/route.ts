import { after } from "next/server";
import { getUser } from "@/lib/account";
import { writeAnswer, type Answer, type AnswerRequest, type HistoryItem } from "@/lib/ai/answer";
import { ProviderError } from "@/lib/ai/provider";
import type { AnswerErrorCode, AnswerEvent } from "@/lib/answer-stream";
import {
  beginAnswer,
  beginGuestAnswer,
  QUICK_FIX_LIMIT_MESSAGE,
  refundGuestQuestion,
  releaseAnswer,
  saveAnswer,
} from "@/lib/answers";
import { findCategory } from "@/lib/categories";
import { isCodeError } from "@/lib/code-errors";
import { getChat } from "@/lib/chats";
import { getGuestId, getNetworkHash } from "@/lib/guest";
import { toPreferences } from "@/lib/preferences";
import { checkQuestion } from "@/lib/questions";
import { questionLimitMessage } from "@/lib/plans";
import { findQuickFix } from "@/lib/quick-fixes";
import { getPlan } from "@/lib/subscriptions";
import {
  discardAttachment,
  readAttachment,
  UploadError,
  uploadErrorMessage,
  type Attachment,
} from "@/lib/uploads";

export const maxDuration = 120;

const BUSY_MESSAGE = "Sage AI is busy right now. Please wait a moment and try again.";
const FAILED_MESSAGE = "Something went wrong. Please try again.";
const MAX_GUEST_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 20_000;

/** Writes one answer and streams it as lines of JSON (AnswerEvent). */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (typeof body !== "object" || body === null) return refuse(400, "failed", FAILED_MESSAGE);
    return await (body.guest ? answerGuest(body) : answerUser(body));
  } catch (error) {
    console.error("Could not start an answer:", error);
    return refuse(500, "failed", FAILED_MESSAGE);
  }
}

async function answerUser(body: Record<string, unknown>) {
  const user = await getUser();
  if (!user) return refuse(401, "failed", "Please log in again to continue.");

  const quickFix = body.quickFix ? findQuickFix(body.quickFix)?.id : null;
  // getChat returns only the user's own chats.
  const [chat, { plan }] = await Promise.all([
    typeof body.chatId === "string" ? getChat(body.chatId) : null,
    getPlan(user.id),
  ]);
  const sourceIndex = chat?.messages.findIndex(({ id }) => id === body.sourceId) ?? -1;
  const source = chat?.messages[sourceIndex];
  // Refusals have no links, and nothing to simplify or shorten.
  const cannotFix = quickFix && source?.links.length === 0;
  if (!chat || !source || quickFix === undefined || cannotFix) {
    return refuse(404, "failed", "This message could not be found. Reload the page.");
  }

  // Read the attached file while the answer is counted, to save time.
  const hasFile = !quickFix && Boolean(source.attachment);
  const [status, file] = await Promise.all([
    beginAnswer(user.id, plan, source.id, quickFix),
    hasFile ? readFile(source.id) : null,
  ]);
  if (status === "none") return refuse(404, "failed", FAILED_MESSAGE);
  if (status === "done") return refuse(409, "done", "Already answered.");
  if (status === "busy") return refuse(409, "busy", "Already being answered.");
  if (status === "limit") {
    const countsAsQuickFix = quickFix || source.kind === "code_error";
    return refuse(
      429,
      "limit",
      countsAsQuickFix ? QUICK_FIX_LIMIT_MESSAGE : questionLimitMessage(plan),
    );
  }

  if (hasFile && !("attachment" in file!)) {
    await releaseAnswer(source.id, quickFix);
    return refuse(422, "failed", file!.error);
  }

  return stream(
    {
      category: findCategory(chat.category)?.id ?? "general",
      preferences: chat.preferences,
      history: chat.messages
        .slice(0, sourceIndex + 1)
        .map((message) => ({ ...message, attachmentName: message.attachment?.name })),
      quickFix,
      fromBrowser: false,
      attachment: file && "attachment" in file ? file.attachment : null,
    },
    {
      questionsLeft: null,
      onSuccess: async (answer) => {
        await saveAnswer(source.id, quickFix, answer);
        // The file was for this answer only.
        if (hasFile) await discardAttachment(source.id).catch((cause) => console.error(cause));
      },
      // Kept for a retry; removed within an hour if unused.
      onFailure: () => releaseAnswer(source.id, quickFix),
    },
  );
}

/** Reads the file attached to a question, or says why it cannot be used. */
async function readFile(
  messageId: number,
): Promise<{ attachment: Attachment } | { error: string }> {
  try {
    const attachment = await readAttachment(messageId);
    if (attachment) return { attachment };
    return {
      error:
        "The file for this question is no longer available. Ask again and attach it once more.",
    };
  } catch (error) {
    if (error instanceof UploadError) return { error: uploadErrorMessage(error) };
    console.error("Could not read an upload:", error instanceof Error ? error.message : error);
    return { error: FAILED_MESSAGE };
  }
}

async function answerGuest(body: Record<string, unknown>) {
  if (await getUser()) {
    return refuse(409, "failed", "You are logged in now. Reload the page to continue.");
  }
  const answerRequest = readGuestRequest(body);
  if (!answerRequest) return refuse(400, "failed", FAILED_MESSAGE);

  const guestId = await getGuestId();
  // "Explain my error" is counted like a quick fix.
  const isQuickFix =
    answerRequest.quickFix !== null || answerRequest.history.at(-1)?.kind === "code_error";
  const { status, left } = await beginGuestAnswer(guestId, await getNetworkHash(), isQuickFix);
  if (status !== "ok") {
    const title =
      status === "guest"
        ? "You have used your 3 guest questions"
        : "Guest questions are used up for today";
    return refuse(429, "limit", title);
  }

  return stream(answerRequest, {
    questionsLeft: left,
    onFailure: async () => {
      if (!isQuickFix) await refundGuestQuestion(guestId);
    },
  });
}

/** Everything a guest sends is untrusted, including the earlier conversation. */
function readGuestRequest(body: Record<string, unknown>): AnswerRequest | null {
  const category = findCategory(body.category);
  const quickFix = body.quickFix ? findQuickFix(body.quickFix)?.id : null;
  const chosen = body.preferences as Record<string, unknown> | null | undefined;
  const preferences = toPreferences(chosen?.educationLevel, chosen?.learningStyles);
  if (!category || !preferences || quickFix === undefined || !Array.isArray(body.history)) {
    return null;
  }

  const history: HistoryItem[] = [];
  for (const item of body.history.slice(-MAX_GUEST_MESSAGES)) {
    const { role, content, kind } = item ?? {};
    if (typeof content !== "string" || content.length > MAX_MESSAGE_LENGTH) return null;
    if (role === "user" && kind === "code_error") {
      if (!isCodeError(content)) return null;
      history.push({ role, content, kind });
    } else if (role === "user") {
      if ("error" in checkQuestion(content)) return null;
      history.push({ role, content });
    } else if (role === "assistant") {
      history.push({ role, content, quickFix: findQuickFix(item.quickFix)?.id ?? null });
    } else {
      return null;
    }
  }
  if (history.at(-1)?.role !== (quickFix ? "assistant" : "user")) return null;
  if (!history.some(({ role }) => role === "user")) return null;
  // The canvas opens code from an answer, so an error to explain follows one.
  if (history.at(-1)?.kind === "code_error" && !history.some(({ role }) => role === "assistant")) {
    return null;
  }
  return { category: category.id, preferences, history, quickFix, fromBrowser: true };
}

function stream(
  answerRequest: AnswerRequest,
  handlers: {
    questionsLeft: number | null;
    onSuccess?: (answer: Answer) => Promise<unknown>;
    onFailure: () => Promise<unknown>;
  },
) {
  const encoder = new TextEncoder();
  let isOpen = true;

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: AnswerEvent) => {
        if (isOpen) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      async function run() {
        send({ type: "start", questionsLeft: handlers.questionsLeft });
        try {
          const answer = await writeAnswer(answerRequest, {
            text: (text) => send({ type: "text", text }),
            restart: () => send({ type: "restart" }),
          });
          await handlers.onSuccess?.(answer);
          send({ type: "done", ...answer });
        } catch (error) {
          console.error("Answer failed:", error instanceof Error ? error.message : error);
          await handlers.onFailure().catch((cause) => console.error(cause));
          const message = error instanceof ProviderError ? BUSY_MESSAGE : FAILED_MESSAGE;
          send({ type: "error", message });
        }
        if (isOpen) controller.close();
      }

      // Finish and save the answer even if the learner's connection drops.
      after(run());
    },
    cancel() {
      isOpen = false;
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      // Stops some proxies from holding the text back.
      "X-Accel-Buffering": "no",
    },
  });
}

function refuse(status: number, code: AnswerErrorCode, message: string) {
  return Response.json({ code, message }, { status });
}
