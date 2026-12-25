"use client";

import { PlusIcon } from "lucide-react";
import { startTransition, useOptimistic, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AdjustButton } from "@/components/chat/adjust-button";
import { SubjectPicker } from "@/components/chat/chat-start";
import { GuestLimitDialog } from "@/components/chat/guest-limit-dialog";
import { MessageList, type LiveAnswer } from "@/components/chat/message-list";
import { QuestionForm, type AskResult, type QuestionBox } from "@/components/chat/question-form";
import { DownloadButton } from "@/components/download/download-button";
import { isTeaching, useFileRequest } from "@/components/download/use-file-request";
import { Notice } from "@/components/form-message";
import { PageBand } from "@/components/page-band";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { requestAnswer } from "@/lib/answer-stream";
import { findCategory, type CategoryId } from "@/lib/categories";
import type { Message } from "@/lib/chats";
import { CODE_ERROR_HEADING, formatCodeError, type CodeError } from "@/lib/code-errors";
import type { FileSource } from "@/lib/files/request";
import { historyUpTo, type QuickFixId } from "@/lib/quick-fixes";
import { cn } from "@/lib/utils";
import { useGuestPreferences } from "./use-guest-preferences";

type Failure = { message: string; retry: () => void };

/** A guest's chat. It lives only on this page and is never saved. */
export function GuestChat({
  hero,
  scenery,
  topBar,
  children,
}: {
  /** The visitor home page, down to the question box. */
  hero: React.ReactNode;
  /** Behind the question box. */
  scenery: React.ReactNode;
  /** Takes the place of the home page's own top bar once the chat starts. */
  topBar: React.ReactNode;
  /** The rest of the visitor home page, hidden once the chat starts. */
  children: React.ReactNode;
}) {
  const box = useRef<QuestionBox>(null);
  const [category, setCategory] = useState<CategoryId>("general");
  const [remembered, savePreferences] = useGuestPreferences();
  const [hintsFirst, setHintsFirst] = useState(false);
  const preferences = { ...remembered, hintsFirst };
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
            hint: item.hint,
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
          const { content, links, hint } = outcome;
          setMessages((current) => [
            ...current,
            { id: current.length, role: "assistant", content, links, hint, ...target },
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

  const fileSource = (messageId: number | null): FileSource => ({
    type: "guest-chat",
    category,
    messageId,
    messages: messages.map(({ id, role, content, sourceId, quickFix, links, hint, kind }) => ({
      id,
      role,
      content,
      sourceId,
      quickFix,
      links,
      hint,
      kind,
    })),
  });
  const files = useFileRequest(messages, fileSource, (question) =>
    startTransition(async () => {
      const result = await ask(question);
      if (result.error) box.current?.fill(question);
    }),
  );

  const started = messages.length > 0 || pendingQuestion !== null;

  // The question box keeps its place in the tree when the chat starts, so what the visitor
  // typed survives if the question is refused. Until then the wrappers draw the home page.
  return (
    <>
      {/* The home page is always in Forest, to go with its photos. */}
      <div
        data-theme={started ? undefined : "forest"}
        className={started ? "contents" : "bg-[#24382f] text-foreground lg:p-4"}
      >
        <div className={started ? "contents" : "overflow-clip bg-background lg:rounded-md"}>
          {started ? (
            <>
              {topBar}
              <PageBand compact>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-semibold">Guest chat</h1>
                    <p className="text-sm text-muted-foreground">
                      {findCategory(category)?.label} · not saved
                    </p>
                  </div>
                  <ConfirmDialog
                    trigger={
                      <Button
                        variant="outline"
                        size="lg"
                        className="text-sm"
                        disabled={live !== null || pendingQuestion !== null}
                      >
                        <PlusIcon aria-hidden />
                        New chat
                      </Button>
                    }
                    title="Start a new chat?"
                    description="Guest chats are not saved, so this one will be gone for good. This does not give back questions you have used."
                    cancelLabel="Keep this chat"
                  >
                    <DialogClose
                      render={<Button size="lg" />}
                      onClick={() => {
                        setMessages([]);
                        setHintsFirst(false);
                        setFailure(null);
                      }}
                    >
                      Start a new chat
                    </DialogClose>
                  </ConfirmDialog>
                </div>
              </PageBand>
            </>
          ) : (
            hero
          )}
          <div
            className={cn(
              "mx-auto flex w-[calc(100%-2rem)] flex-col gap-6",
              started ? "max-w-3xl flex-1 pt-6" : "max-w-5xl",
            )}
          >
            {started && (
              <>
                <MessageList
                  messages={messages}
                  live={live}
                  pendingQuestion={pendingQuestion}
                  onExplainError={explainError}
                  quizSource={({ content }) => ({
                    guest: true,
                    category,
                    preferences,
                    answer: content,
                  })}
                  fileSource={({ id }) => fileSource(id)}
                  onQuizCounted={setQuestionsLeft}
                  failure={failure && { message: failure.message, onRetry: failure.retry }}
                  onQuickFix={(sourceId, quickFix) =>
                    void write(historyUpTo(messages, sourceId), quickFix)
                  }
                />
                {!live && !pendingQuestion && messages.filter(isTeaching).length > 1 && (
                  <DownloadButton
                    source={fileSource(null)}
                    label="Download chat"
                    className="self-center"
                  />
                )}
                {files.dialog}
                {questionsLeft !== null && !live && !failure && (
                  <Notice>{leftMessage(questionsLeft)}</Notice>
                )}
              </>
            )}
            <div
              id="ask"
              className={
                started
                  ? "contents"
                  : "relative isolate scroll-mt-6 overflow-hidden rounded-3xl bg-card px-3 pt-24 pb-6 sm:px-8 sm:pt-52 sm:pb-10"
              }
            >
              {!started && scenery}
              <div
                className={
                  started
                    ? "contents"
                    : "mx-auto max-w-2xl rounded-[2rem] border border-white/50 bg-card/85 p-2.5 md:bg-card/60 md:backdrop-blur-md"
                }
              >
                <QuestionForm
                  ref={box}
                  pinned={started}
                  disabled={live !== null}
                  attach="signup"
                  onAsk={(question) => (files.open(question) ? Promise.resolve({}) : ask(question))}
                  adjustButton={
                    <AdjustButton
                      preferences={preferences}
                      description="Your level and styles are remembered in this browser. Hints first is for this chat only."
                      onSave={({ hintsFirst: hints, ...next }) => {
                        setHintsFirst(hints);
                        savePreferences(next);
                        return {};
                      }}
                    />
                  }
                />
              </div>
            </div>
            {!started && (
              <SubjectPicker
                value={category}
                onChange={setCategory}
                onExample={(question) => box.current?.fill(question)}
              />
            )}
          </div>
          {!started && children}
        </div>
      </div>
      <GuestLimitDialog title={limitTitle} onClose={() => setLimitTitle(null)} />
    </>
  );
}

function leftMessage(left: number) {
  if (left === 0) return "That was your last guest question. Sign up free to keep asking.";
  return `${left} guest ${left === 1 ? "question" : "questions"} left.`;
}
