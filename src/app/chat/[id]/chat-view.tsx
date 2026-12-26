"use client";

import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useEffectEvent, useOptimistic, useRef, useState } from "react";
import { AdjustButton } from "@/components/chat/adjust-button";
import { CardsButton } from "@/components/chat/cards-button";
import { MessageList, type LiveAnswer } from "@/components/chat/message-list";
import { QuestionForm, type QuestionBox } from "@/components/chat/question-form";
import { uploadFile } from "@/components/chat/upload-file";
import { DownloadButton } from "@/components/download/download-button";
import { isTeaching, useFileRequest } from "@/components/download/use-file-request";
import { PageBand } from "@/components/page-band";
import { requestAnswer, startAnswer, takeEarlyAnswer } from "@/lib/answer-stream";
import { findCategory } from "@/lib/categories";
import type { Chat } from "@/lib/chats";
import { CODE_ERROR_HEADING, type CodeError } from "@/lib/code-errors";
import { EDUCATION_LEVELS, LEARNING_STYLES } from "@/lib/preferences";
import type { QuickFixId } from "@/lib/quick-fixes";
import {
  adjustChat,
  askInChat,
  explainErrorInChat,
  markAnswer,
  removePicture,
  saveToNotes,
} from "./actions";

const BUSY_WAIT_MS = 3_000;

type Target = { sourceId: number; quickFix: QuickFixId | null };

export function ChatView({ chat, canMakePictures }: { chat: Chat; canMakePictures: boolean }) {
  const router = useRouter();
  const [writing, setWriting] = useState<LiveAnswer | null>(null);
  const [failure, setFailure] = useState<(Target & { message: string }) | null>(null);
  const box = useRef<QuestionBox>(null);
  const startedFor = useRef<number | null>(null);
  // Shown while the question is saved; the saved one replaces it.
  const [pendingQuestion, showPendingQuestion] = useOptimistic<string | null>(null);

  // The finished text stays on screen until the saved answer has loaded.
  const isSaved = (target: Target) =>
    chat.messages.some(
      ({ sourceId, quickFix }) => sourceId === target.sourceId && quickFix === target.quickFix,
    );
  const live = writing && !isSaved(writing) ? writing : null;

  async function write(target: Target) {
    setFailure(null);
    setWriting({ ...target, text: "" });
    const showText = (text: string) => setWriting({ ...target, text });
    let outcome;
    do {
      outcome = await ((target.quickFix === null && takeEarlyAnswer(chat.id, showText)) ||
        requestAnswer({ chatId: chat.id, ...target }, { text: showText }));
      // Another tab is writing this answer; look again shortly.
      if (!outcome.ok && outcome.code === "busy") {
        await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
      }
    } while (!outcome.ok && outcome.code === "busy");

    if (outcome.ok) setWriting({ ...target, text: outcome.content });
    if (outcome.ok || outcome.code === "done") {
      router.refresh();
    } else {
      setWriting(null);
      setFailure({ ...target, message: outcome.message });
    }
  }

  /** Saves a question, then asks for its answer while the page loads the question. */
  async function send<T extends { error?: string }>(save: Promise<T>): Promise<T> {
    const result = await save;
    if (!result.error) {
      startAnswer(chat.id);
      router.refresh();
    }
    return result;
  }

  function explainError(request: CodeError) {
    return new Promise<{ error?: string }>((resolve) =>
      startTransition(async () => {
        showPendingQuestion(CODE_ERROR_HEADING);
        resolve(await send(explainErrorInChat(chat.id, request)));
      }),
    );
  }

  const files = useFileRequest(
    chat.messages,
    (messageId) =>
      messageId === null
        ? { type: "chat", chatId: chat.id }
        : { type: "answer", chatId: chat.id, messageId },
    (question) =>
      startTransition(async () => {
        showPendingQuestion(question);
        const result = await send(askInChat(chat.id, question));
        if (result.error) box.current?.fill(question);
      }),
  );

  // A chat that ends with a question still needs its answer.
  const last = chat.messages.at(-1);
  const waitingId = last?.role === "user" ? last.id : null;
  const answerQuestion = useEffectEvent((sourceId: number) => {
    // This page can be hidden and shown again; ask only once for each question.
    if (startedFor.current === sourceId) return;
    startedFor.current = sourceId;
    void write({ sourceId, quickFix: null });
  });
  useEffect(() => {
    if (waitingId !== null) answerQuestion(waitingId);
  }, [waitingId]);

  const { educationLevel, learningStyles, hintsFirst } = chat.preferences;
  const tags = [
    findCategory(chat.category)?.label ?? "General",
    ...EDUCATION_LEVELS.filter(({ id }) => id === educationLevel && id !== "not_sure"),
    ...LEARNING_STYLES.filter(({ id }) => learningStyles.includes(id)),
    ...(hintsFirst ? ["Hints first"] : []),
  ].map((tag) => (typeof tag === "string" ? tag : tag.label));

  return (
    <>
      <PageBand compact>
        <div className="flex flex-col gap-2.5">
          <Link
            href="/chats"
            className="flex items-center gap-1 self-start py-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeftIcon aria-hidden className="size-4" />
            My chats
          </Link>
          <h1 className="line-clamp-2 text-xl font-semibold wrap-anywhere sm:text-2xl">
            {chat.title}
          </h1>
          <ul aria-label="Settings for this chat" className="flex flex-wrap gap-2 text-xs">
            {tags.map((tag) => (
              <li key={tag} className="rounded-full border bg-card px-3 py-1">
                {tag}
              </li>
            ))}
          </ul>
        </div>
      </PageBand>
      <div className="mx-auto flex w-[calc(100%-2rem)] max-w-3xl flex-1 flex-col gap-6 pt-6">
        <MessageList
          messages={chat.messages}
          live={live}
          failure={failure && { message: failure.message, onRetry: () => write(failure) }}
          onQuickFix={(sourceId, quickFix) => write({ sourceId, quickFix })}
          feedback={{ values: chat.feedback, onMark: markAnswer }}
          pictures={
            canMakePictures
              ? {
                  values: chat.pictures,
                  onMade: () => router.refresh(),
                  onDelete: removePicture,
                }
              : undefined
          }
          notes={{ values: chat.notes, onSave: (messageId) => saveToNotes(chat.id, messageId) }}
          pendingQuestion={pendingQuestion}
          onExplainError={explainError}
          quizSource={({ id }) => ({ messageId: id })}
          fileSource={({ id }) => ({ type: "answer", chatId: chat.id, messageId: id })}
          onQuizCounted={() => router.refresh()}
        />
        {/* Refusals have no links, and nothing to learn. */}
        {!live && !pendingQuestion && chat.messages.some(isTeaching) && (
          <div className="flex flex-wrap justify-center gap-2">
            <CardsButton source={{ chatId: chat.id }} onMade={() => router.refresh()} />
            <DownloadButton source={{ type: "chat", chatId: chat.id }} label="Download chat" />
          </div>
        )}
        {files.dialog}
        <QuestionForm
          ref={box}
          pinned
          disabled={live !== null}
          attach="allowed"
          category={findCategory(chat.category)?.id}
          onStudied={() => router.refresh()}
          onAsk={async (question, file) => {
            if (!file && files.open(question)) return {};
            showPendingQuestion(question);
            const upload = file ? await uploadFile(file) : null;
            if (upload && "error" in upload) return upload;
            return send(askInChat(chat.id, question, upload?.uploadId));
          }}
          adjustButton={
            <AdjustButton
              preferences={chat.preferences}
              onSave={(preferences) => adjustChat(chat.id, preferences)}
            />
          }
        />
      </div>
    </>
  );
}
