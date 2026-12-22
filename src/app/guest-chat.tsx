"use client";

import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { AdjustButton } from "@/components/chat/adjust-button";
import { CategoryField } from "@/components/chat/category-field";
import { GuestLimitDialog } from "@/components/chat/guest-limit-dialog";
import { MessageList, type LiveAnswer } from "@/components/chat/message-list";
import { QuestionForm, type AskResult } from "@/components/chat/question-form";
import { Notice } from "@/components/form-message";
import { requestAnswer } from "@/lib/answer-stream";
import type { CategoryId } from "@/lib/categories";
import type { Message } from "@/lib/chats";
import { CODE_ERROR_HEADING, formatCodeError, type CodeError } from "@/lib/code-errors";
import type { QuickFixId } from "@/lib/quick-fixes";
import { useGuestPreferences } from "./use-guest-preferences";

type Failure = { message: string; retry: () => void };

/** A guest's chat. It lives only on this page and is never saved. */
export function GuestChat() {
  const [category, setCategory] = useState<CategoryId>("general");
  const [preferences, savePreferences] = useGuestPreferences();
  const [messages, setMessages] = useState<Message[]>([]);
  const [live, setLive] = useState<LiveAnswer | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [questionsLeft, setQuestionsLeft] = useState<number | null>(null);
  const [limitTitle, setLimitTitle] = useState<string | null>(null);
  // Shown until the server accepts the question.
  const [pendingQuestion, showPendingQuestion] = useOptimistic<string | null>(null);

  /** Answers the last message of the history. Resolves once it is accepted or refused. */
  function write(history: Message[], quickFix: QuickFixId | null): Promise<AskResult> {
    const sourceId = history[history.length - 1].id;
    const target = { sourceId, quickFix };
    return new Promise((resolve) => {
      let accepted = false;
      requestAnswer(
        {
          guest: true,
          category,
          preferences,
          quickFix,
          history: history.map((item) => ({
            role: item.role,
            content: item.content,
            quickFix: item.quickFix,
            kind: item.kind,
          })),
        },
        {
          start: (left) => {
            accepted = true;
            setFailure(null);
            if (!quickFix) {
              setMessages(history);
              setQuestionsLeft(left);
            }
            setLive({ ...target, text: "" });
            resolve({});
          },
          text: (text) => setLive({ ...target, text }),
        },
      ).then((outcome) => {
        setLive(null);
        if (outcome.ok) {
          const { content, links } = outcome;
          setMessages((current) => [
            ...current,
            { id: current.length, role: "assistant", content, links, ...target },
          ]);
        } else if (outcome.code === "limit") {
          setLimitTitle(outcome.message);
          resolve({ keep: true });
        } else if (accepted || quickFix) {
          setFailure({
            message: outcome.message,
            retry: () => void write(history, quickFix),
          });
          resolve({});
        } else {
          resolve({ error: outcome.message });
        }
      });
    });
  }

  function ask(content: string) {
    const question: Message = {
      id: messages.length,
      role: "user",
      content,
      sourceId: null,
      quickFix: null,
      links: [],
    };
    showPendingQuestion(content);
    return write([...messages, question], null);
  }

  function explainError(request: CodeError) {
    const checked = formatCodeError(request);
    if ("error" in checked) return Promise.resolve(checked);
    const question: Message = {
      id: messages.length,
      role: "user",
      content: checked.content,
      sourceId: null,
      quickFix: null,
      links: [],
      kind: "code_error",
    };
    return new Promise<AskResult>((resolve) =>
      startTransition(async () => {
        showPendingQuestion(CODE_ERROR_HEADING);
        resolve(await write([...messages, question], null));
      }),
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm">
        Try 3 questions without an account. Guest chats are not saved.{" "}
        <Link href="/privacy" className="inline-block py-1 underline underline-offset-4">
          Privacy
        </Link>
      </p>
      <CategoryField value={category} onChange={setCategory} />
      {(messages.length > 0 || pendingQuestion) && (
        <MessageList
          messages={messages}
          live={live}
          pendingQuestion={pendingQuestion}
          onExplainError={explainError}
          failure={failure && { message: failure.message, onRetry: failure.retry }}
          onQuickFix={(sourceId, quickFix) => void write(messages.slice(0, sourceId + 1), quickFix)}
        />
      )}
      {questionsLeft !== null && !live && !failure && <Notice>{leftMessage(questionsLeft)}</Notice>}
      <QuestionForm
        disabled={live !== null}
        attach="signup"
        onAsk={ask}
        adjustButton={
          <AdjustButton
            preferences={preferences}
            description="Your choices are remembered in this browser."
            onSave={(next) => {
              savePreferences(next);
              return {};
            }}
          />
        }
      />
      <GuestLimitDialog title={limitTitle} onClose={() => setLimitTitle(null)} />
    </div>
  );
}

function leftMessage(left: number) {
  if (left === 0) return "That was your last guest question. Sign up free to keep asking.";
  return `${left} guest ${left === 1 ? "question" : "questions"} left.`;
}
