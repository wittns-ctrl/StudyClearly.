"use client";

import { CheckIcon, CopyIcon, ExternalLinkIcon, UserIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { CanvasProvider } from "@/components/canvas/canvas-context";
import { DownloadButton } from "@/components/download/download-button";
import { FormError } from "@/components/form-message";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import type { Message } from "@/lib/chats";
import type { FileSource } from "@/lib/files/request";
import type { AnswerPicture } from "@/lib/picture-client";
import type { QuizSource } from "@/lib/quiz-client";
import { CODE_ERROR_HEADING, type CodeError } from "@/lib/code-errors";
import {
  answerLabel,
  canFollow,
  HINT_STEPS,
  QUICK_FIXES,
  type HintStepId,
  type QuickFixId,
} from "@/lib/quick-fixes";
import { findLinks } from "@/lib/trusted-links";
import { AnswerPictures } from "./answer-pictures";
import { PictureButton } from "./picture-button";
import { AttachmentIcon } from "./question-form";
import { QuizButton } from "./quiz-button";

// Loaded only when there is an answer to show; the math renderer is large.
const AnswerText = dynamic(() => import("./answer-text").then((module) => module.AnswerText));

// Reads formulas like the files do, so it comes with the same large parts.
const ListenButton = dynamic(() => import("./listen-button").then((module) => module.ListenButton));

const ANSWER = "flex flex-col gap-3 rounded-3xl rounded-tl-lg bg-card p-4 shadow-soft sm:p-5";
const QUESTION =
  "rounded-3xl rounded-tr-lg border border-brand/30 bg-brand-soft px-4 py-3 wrap-anywhere whitespace-pre-wrap";

/** An answer that is being written. */
export type LiveAnswer = { sourceId: number; quickFix: QuickFixId | null; text: string };

type Props = {
  messages: Message[];
  live: LiveAnswer | null;
  failure: { message: string; onRetry?: () => void } | null;
  /** A question that is still being sent, shown straight away. */
  pendingQuestion?: string | null;
  onQuickFix: (sourceId: number, quickFix: QuickFixId) => void;
  /** Saved chats only: whether each answer was usable. */
  feedback?: {
    values: Record<number, boolean>;
    onMark: (messageId: number, usable: boolean) => Promise<{ error?: string }>;
  };
  /** Sends an error from the code canvas to the AI. */
  onExplainError?: (request: CodeError) => Promise<{ error?: string }>;
  /** Saved chats only: AI pictures under the answers. */
  pictures?: {
    values: Record<number, AnswerPicture[]>;
    onMade: () => void;
    onDelete: (id: string) => Promise<{ error?: string }>;
  };
  /** What "Quiz me on this" makes a quiz from. */
  quizSource: (answer: Message) => QuizSource;
  /** What "Download" under an answer makes a file from. */
  fileSource: (answer: Message) => FileSource;
  /** A new quiz was counted as a question. Guests are told how many they have left. */
  onQuizCounted?: (questionsLeft: number | null) => void;
};

export function MessageList({
  messages,
  live,
  failure,
  onQuickFix,
  feedback,
  pendingQuestion,
  onExplainError,
  quizSource,
  fileSource,
  onQuizCounted,
  pictures,
}: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const lastQuestionId = messages.findLast(({ role }) => role === "user")?.id;
  const isWriting = live !== null || Boolean(pendingQuestion);
  const hasFailed = failure !== null;
  /** "Answer", "Answer 2"..., so that screen readers can tell them apart. */
  const answers = messages.filter(({ role }) => role === "assistant");
  const answerName = (id: number | null) => {
    const index = id === null ? answers.length : answers.findIndex((answer) => answer.id === id);
    return index === 0 ? "Answer" : `Answer ${index + 1}`;
  };
  const liveHint =
    live?.quickFix === "next_hint"
      ? (messages.find(({ id }) => id === live.sourceId)?.hint ?? 0) + 1
      : null;

  // Move to the end for a new question or quick fix, but not while the answer
  // grows, so it can be read from its first line.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lastQuestionId, live?.sourceId, live?.quickFix, hasFailed, pendingQuestion]);

  return (
    <CanvasProvider onExplain={onExplainError} canExplain={!isWriting}>
      <div className="flex flex-1 flex-col gap-5">
        {messages.map((message) =>
          message.role === "user" && message.kind === "code_error" ? (
            <CodeErrorRequest key={message.id} content={message.content} />
          ) : message.role === "user" ? (
            <Question key={message.id}>
              {message.attachment && (
                <span className="mb-1 flex items-center gap-1.5 text-sm">
                  <AttachmentIcon type={message.attachment.kind} />
                  <span className="truncate">{message.attachment.name}</span>
                  <span className="sr-only">(attached file)</span>
                </span>
              )}
              {message.content}
            </Question>
          ) : (
            <section
              key={message.id}
              aria-label={answerName(message.id)}
              className="flex flex-col gap-2"
            >
              <AnswerName copy={message.content}>
                {message.links.length > 0 && (
                  <DownloadButton
                    source={fileSource(message)}
                    variant="ghost"
                    className="px-3 text-sm text-muted-foreground"
                    about="this answer"
                  />
                )}
              </AnswerName>
              <div className={ANSWER}>
                <AnswerLabel label={answerLabel(message.quickFix, message.hint)} />
                <AnswerText>{message.content}</AnswerText>
                {pictures?.values[message.id] && (
                  <AnswerPictures
                    pictures={pictures.values[message.id]}
                    onDelete={pictures.onDelete}
                  />
                )}
                {/* Only the latest hint, and only until the answer is shown. */}
                {message.hint &&
                  live?.sourceId !== message.id &&
                  usedQuickFixes(messages, message.id).length === 0 && (
                    <HintButtons
                      hint={message.hint}
                      disabled={isWriting}
                      onPick={(step) => onQuickFix(message.id, step)}
                    />
                  )}
                <TrustedLinks urls={message.links} />
                {/* Refusals have no links, and nothing to simplify, shorten or mark. */}
                {feedback && message.links.length > 0 && (
                  <UsableQuestion
                    value={feedback.values[message.id]}
                    onMark={(usable) => feedback.onMark(message.id, usable)}
                    quickFixesLeft={QUICK_FIXES.filter(
                      ({ id }) => !usedQuickFixes(messages, message.id).includes(id),
                    ).map(({ label }) => label)}
                  />
                )}
                {message.links.length > 0 && (
                  <QuickFixButtons
                    used={usedQuickFixes(messages, message.id)}
                    disabled={isWriting}
                    onPick={(quickFix) => onQuickFix(message.id, quickFix)}
                  />
                )}
                {message.links.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <QuizButton source={quizSource(message)} onCounted={onQuizCounted} />
                    {pictures && <PictureButton messageId={message.id} onMade={pictures.onMade} />}
                  </div>
                )}
              </div>
            </section>
          ),
        )}
        {pendingQuestion && !live && <PendingQuestion question={pendingQuestion} />}
        {live && (
          <section aria-label={answerName(null)} aria-busy className="flex flex-col gap-2">
            <AnswerName />
            <div className={ANSWER}>
              <AnswerLabel label={answerLabel(live.quickFix, liveHint)} />
              {live.text ? <AnswerText writing>{live.text}</AnswerText> : <Thinking />}
            </div>
          </section>
        )}
        {failure && (
          <div className="flex flex-col items-start gap-2">
            <FormError>{failure.message}</FormError>
            {failure.onRetry && (
              <Button variant="outline" size="lg" onClick={failure.onRetry}>
                Try again
              </Button>
            )}
          </div>
        )}
        <p role="status" className="sr-only">
          {isWriting ? "Sage is writing an answer." : ""}
        </p>
        {/* The margin keeps the end clear of the pinned question box. */}
        <div ref={endRef} className="scroll-mb-64" />
      </div>
    </CanvasProvider>
  );
}

/** An "Explain my error" request, with the code and error folded away. */
function CodeErrorRequest({ content }: { content: string }) {
  return (
    <Question>
      <p>{CODE_ERROR_HEADING}</p>
      <details className="text-sm whitespace-normal">
        <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">
          Show my code and error
        </summary>
        <div className="[&_pre]:bg-background">
          <AnswerText>{content.slice(CODE_ERROR_HEADING.length).trim()}</AnswerText>
        </div>
      </details>
    </Question>
  );
}

/** A question on its way to the server, with the answer about to start. */
export function PendingQuestion({ question }: { question: string }) {
  return (
    <>
      <Question>{question}</Question>
      <div aria-busy className="flex flex-col gap-2">
        <AnswerName />
        <div className={ANSWER}>
          <Thinking />
        </div>
      </div>
    </>
  );
}

function Question({ children }: { children: React.ReactNode }) {
  return (
    <div className="ml-8 flex flex-col items-end gap-2 self-end">
      <p className="flex items-center gap-2 text-sm font-medium">
        You
        <span
          aria-hidden
          className="grid size-7 place-items-center rounded-full bg-brand-soft text-brand-text"
        >
          <UserIcon className="size-4" />
        </span>
      </p>
      <div className={QUESTION}>{children}</div>
    </div>
  );
}

function Thinking() {
  return <p className="animate-pulse text-muted-foreground">Sage is thinking…</p>;
}

/** "Sage" above an answer, with Listen, Copy and others once it is finished. */
function AnswerName({ copy, children }: { copy?: string; children?: React.ReactNode }) {
  const [problem, setProblem] = useState<string>();
  return (
    <>
      <div className="flex min-h-9 items-center gap-2 text-sm font-medium">
        <LogoMark className="size-7" />
        Sage
        <span className="ml-auto flex">
          {copy && <ListenButton text={copy} onProblem={setProblem} />}
          {copy && <CopyButton text={copy} />}
          {children}
        </span>
      </div>
      <FormError>{problem}</FormError>
    </>
  );
}

function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2_000);
  }

  return (
    <Button
      variant="ghost"
      size="lg"
      className="px-3 text-sm text-muted-foreground"
      onClick={() => void copy()}
    >
      {state === "copied" ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
      <span aria-live="polite">
        {state === "copied" ? "Copied" : state === "failed" ? "Could not copy" : "Copy"}
      </span>
    </Button>
  );
}

function AnswerLabel({ label }: { label: string | null }) {
  return label && <p className="text-sm font-medium text-muted-foreground">{label}</p>;
}

function HintButtons({
  hint,
  disabled,
  onPick,
}: {
  hint: number;
  disabled: boolean;
  onPick: (step: HintStepId) => void;
}) {
  const steps = HINT_STEPS.filter(({ id }) => canFollow(id, { hint, links: [] }));
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">Try it yourself first. Still stuck?</p>
      <div className="flex flex-wrap gap-2">
        {steps.map(({ id, label }, index) => (
          <Button
            key={id}
            variant={index === 0 ? "default" : "outline"}
            size="lg"
            className="text-sm"
            disabled={disabled}
            onClick={() => onPick(id)}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}

function TrustedLinks({ urls }: { urls: string[] }) {
  const links = findLinks(urls);
  if (links.length === 0) return null;
  return (
    <div className="text-sm">
      <p className="text-muted-foreground">Learn more</p>
      <ul className="flex flex-wrap gap-x-4">
        {links.map(({ url, title }) => (
          <li key={url}>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 underline underline-offset-4"
            >
              {title}
              <ExternalLinkIcon aria-hidden className="size-3.5" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function QuickFixButtons({
  used,
  disabled,
  onPick,
}: {
  used: (QuickFixId | null)[];
  disabled: boolean;
  onPick: (quickFix: QuickFixId) => void;
}) {
  const available = QUICK_FIXES.filter(({ id }) => !used.includes(id));
  if (available.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {available.map(({ id, label }) => (
        <Button
          key={id}
          variant="outline"
          size="lg"
          className="px-3 text-sm"
          disabled={disabled}
          onClick={() => onPick(id)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}

/** The quick fixes already asked for an answer. */
function usedQuickFixes(messages: Message[], answerId: number) {
  return messages.filter(({ sourceId }) => sourceId === answerId).map(({ quickFix }) => quickFix);
}

function UsableQuestion({
  value,
  onMark,
  quickFixesLeft,
}: {
  value: boolean | undefined;
  onMark: (usable: boolean) => Promise<{ error?: string }>;
  /** Labels of the quick fix buttons shown below, to suggest after "No". */
  quickFixesLeft: string[];
}) {
  const [shown, setShown] = useState(value);
  const [error, setError] = useState<string>();

  async function mark(usable: boolean) {
    const before = shown;
    setShown(usable);
    setError(undefined);
    const result = await onMark(usable).catch(() => ({
      error: "Could not save your answer. Check your connection and try again.",
    }));
    if (result.error) {
      setShown(before);
      setError(result.error);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div role="group" aria-label="Was this answer usable?" className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Was this usable?</span>
        {[true, false].map((usable) => (
          <Button
            key={String(usable)}
            variant={shown === usable ? "secondary" : "ghost"}
            size="lg"
            className="px-3 text-sm aria-pressed:font-semibold"
            aria-pressed={shown === usable}
            onClick={() => void mark(usable)}
          >
            {usable ? "Yes" : "No"}
          </Button>
        ))}
      </div>
      {shown !== undefined && !error && (
        <p role="status" className="text-sm text-muted-foreground">
          {shown
            ? "Thanks, this helps us improve answers."
            : quickFixesLeft.length > 0
              ? `Sorry about that. Try ${orList(quickFixesLeft)} below, or ask again in your own words.`
              : "Sorry about that. Try asking again in your own words."}
        </p>
      )}
      <FormError>{error}</FormError>
    </div>
  );
}

/** "A", "A or B", "A, B or C". */
function orList(items: string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;
}
