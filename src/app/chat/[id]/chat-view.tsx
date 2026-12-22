"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useEffectEvent, useOptimistic, useRef, useState } from "react";
import { CategoryTile } from "@/components/category-tile";
import { AdjustButton } from "@/components/chat/adjust-button";
import { MessageList, type LiveAnswer } from "@/components/chat/message-list";
import { QuestionForm } from "@/components/chat/question-form";
import { uploadFile } from "@/components/chat/upload-file";
import { buttonVariants } from "@/components/ui/button";
import { requestAnswer } from "@/lib/answer-stream";
import { findCategory } from "@/lib/categories";
import type { Chat } from "@/lib/chats";
import { CODE_ERROR_HEADING, type CodeError } from "@/lib/code-errors";
import type { QuickFixId } from "@/lib/quick-fixes";
import { cn } from "@/lib/utils";
import { adjustChat, askInChat, explainErrorInChat, markAnswer } from "./actions";

const BUSY_WAIT_MS = 3_000;

type Target = { sourceId: number; quickFix: QuickFixId | null };

export function ChatView({ chat }: { chat: Chat }) {
  const router = useRouter();
  const [writing, setWriting] = useState<LiveAnswer | null>(null);
  const [failure, setFailure] = useState<(Target & { message: string }) | null>(null);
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
    let outcome;
    do {
      outcome = await requestAnswer(
        { chatId: chat.id, ...target },
        { text: (text) => setWriting({ ...target, text }) },
      );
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

  function explainError(request: CodeError) {
    return new Promise<{ error?: string }>((resolve) =>
      startTransition(async () => {
        showPendingQuestion(CODE_ERROR_HEADING);
        resolve(await explainErrorInChat(chat.id, request));
      }),
    );
  }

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

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2.5 text-sm font-medium">
          <CategoryTile category={chat.category} />
          {findCategory(chat.category)?.label ?? "General"}
        </p>
        <Link
          href="/"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "text-sm lg:hidden")}
        >
          New chat
        </Link>
      </div>
      <MessageList
        messages={chat.messages}
        live={live}
        failure={failure && { message: failure.message, onRetry: () => write(failure) }}
        onQuickFix={(sourceId, quickFix) => write({ sourceId, quickFix })}
        feedback={{ values: chat.feedback, onMark: markAnswer }}
        pendingQuestion={pendingQuestion}
        onExplainError={explainError}
      />
      <QuestionForm
        pinned
        disabled={live !== null}
        attach="allowed"
        onAsk={async (question, file) => {
          showPendingQuestion(question);
          const upload = file ? await uploadFile(file) : null;
          if (upload && "error" in upload) return upload;
          return askInChat(chat.id, question, upload?.uploadId);
        }}
        adjustButton={
          <AdjustButton
            preferences={chat.preferences}
            onSave={(preferences) => adjustChat(chat.id, preferences)}
          />
        }
      />
    </>
  );
}
