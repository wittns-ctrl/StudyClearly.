import { after } from "next/server";
import { getUser } from "@/lib/account";
import {
  provider,
  writeAnswer,
  type Answer,
  type AnswerRequest,
  type HistoryItem,
} from "@/lib/ai/answer";
import { ProviderError } from "@/lib/ai/provider";
import type { AnswerErrorCode, AnswerEvent } from "@/lib/answer-stream";
import {
  beginAnswer,
  beginGuestAnswer,
  HINT_LIMIT_MESSAGE,
  QUICK_FIX_LIMIT_MESSAGE,
  refundGuestQuestion,
  releaseAnswer,
  saveAnswer,
} from "@/lib/answers";
import { findCategory } from "@/lib/categories";
import { isCodeError } from "@/lib/code-errors";
import { getChat } from "@/lib/chats";
import { getGuestId, getNetworkHash } from "@/lib/guest";
import { toChatPreferences } from "@/lib/preferences";
import { checkQuestion } from "@/lib/questions";
import { questionLimitMessage } from "@/lib/plans";
import {
  canFollow,
  findQuickFix,
  hintToWrite,
  historyUpTo,
  isHintStep,
  MAX_HINTS,
} from "@/lib/quick-fixes";
import { getPlan } from "@/lib/subscriptions";
import {
  discardAttachment,
  readAttachment,
  removeExpired,
  UploadError,
  uploadErrorMessage,
  type Attachment,
} from "@/lib/uploads";

export const maxDuration = 120;

const BUSY_MESSAGE = "Sage is busy right now. Please wait a moment and try again.";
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

  void provider.connect?.();
  const quickFix = body.quickFix ? findQuickFix(body.quickFix)?.id : null;
  // getChat returns only the user's own chats.
  const [chat, { plan }] = await Promise.all([
    typeof body.chatId === "string" ? getChat(body.chatId) : null,
    getPlan(user.id),
  ]);
  const source =
    body.sourceId === null
      ? chat?.messages.at(-1)
      : chat?.messages.find(({ id }) => id === body.sourceId);
  const cannotFix = quickFix && source && !canFollow(quickFix, source);
  if (!chat || !source || quickFix === undefined || cannotFix) {
    return refuse(404, "failed", "This message could not be found. Reload the page.");
  }

  after(removeExpired);
  const { hintsFirst } = chat.preferences;
  const history = historyUpTo(chat.messages, source.id);
  // After a hint, the question and its file are still needed.
  const question = isHintStep(quickFix) ? history.findLast(({ role }) => role === "user") : source;
  const hasFile = Boolean(question?.attachment);
  // Read the attached file while the answer is counted, to save time.
  const [status, file] = await Promise.all([
    beginAnswer(user.id, plan, source.id, quickFix),
    hasFile ? readFile(question!.id) : null,
  ]);
  if (status === "none") return refuse(404, "failed", FAILED_MESSAGE);
  if (status === "done") return refuse(409, "done", "Already answered.");
  if (status === "busy") return refuse(409, "busy", "Already being answered.");
  if (status === "limit") {
    const countsAsQuickFix = quickFix || source.kind === "code_error";
    return refuse(
      429,
      "limit",
      quickFix === "next_hint"
        ? HINT_LIMIT_MESSAGE
        : countsAsQuickFix
          ? QUICK_FIX_LIMIT_MESSAGE
          : questionLimitMessage(plan),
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
      history: history.map((message) => ({
        ...message,
        attachmentName: message.attachment?.name,
      })),
      quickFix,
      hint: hintToWrite(hintsFirst, quickFix, source),
      fromBrowser: false,
      attachment: file && "attachment" in file ? file.attachment : null,
    },
    {
      questionsLeft: null,
      onSuccess: async (answer) => {
        await saveAnswer(source.id, quickFix, answer);
        // The file was for this answer only. After a hint, the answer still needs it.
        if (hasFile && !answer.hint) {
          await discardAttachment(question!.id).catch((cause) => console.error(cause));
        }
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

  void provider.connect?.();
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
  const preferences = toChatPreferences(body.preferences);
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
  const last = history.at(-1)!;
  const { hint } = body.history.at(-1);
  const isHint = Number.isInteger(hint) && hint >= 1 && hint <= MAX_HINTS;
  const source = { content: last.content, kind: last.kind, hint: isHint ? hint : null };
  // The browser does not send links; an answer without them has no buttons.
  if (quickFix && !canFollow(quickFix, { ...source, links: ["any"] })) return null;
  return {
    category: category.id,
    preferences,
    history,
    quickFix,
    hint: hintToWrite(preferences.hintsFirst, quickFix, source),
    fromBrowser: true,
  };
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
