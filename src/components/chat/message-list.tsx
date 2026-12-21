"use client";

import { ExternalLinkIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import type { Message } from "@/lib/chats";
import { findQuickFix, QUICK_FIXES, type QuickFixId } from "@/lib/quick-fixes";
import { findLinks } from "@/lib/trusted-links";

// Loaded only when there is an answer to show; the math renderer is large.
const AnswerText = dynamic(() => import("./answer-text").then((module) => module.AnswerText));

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
};

export function MessageList({
  messages,
  live,
  failure,
  onQuickFix,
  feedback,
  pendingQuestion,
}: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const lastQuestionId = messages.findLast(({ role }) => role === "user")?.id;
  const isWriting = live !== null || Boolean(pendingQuestion);
  const hasFailed = failure !== null;

  // Move to the end for a new question or quick fix, but not while the answer
  // grows, so it can be read from its first line.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lastQuestionId, live?.sourceId, live?.quickFix, hasFailed, pendingQuestion]);

  return (
    <div className="flex flex-1 flex-col gap-5">
      {messages.map((message) =>
        message.role === "user" ? (
          <div
            key={message.id}
            className="ml-8 self-end rounded-xl bg-muted px-4 py-3 wrap-anywhere whitespace-pre-wrap"
          >
            <span className="sr-only">You: </span>
            {message.content}
          </div>
        ) : (
          <section key={message.id} aria-label="Answer" className="flex flex-col gap-3">
            <QuickFixLabel id={message.quickFix} />
            <AnswerText>{message.content}</AnswerText>
            <TrustedLinks urls={message.links} />
            {/* Refusals have no links, and nothing to simplify, shorten or mark. */}
            {feedback && message.links.length > 0 && (
              <UsableQuestion
                value={feedback.values[message.id]}
                onMark={(usable) => feedback.onMark(message.id, usable)}
              />
            )}
            {message.links.length > 0 && (
              <QuickFixButtons
                used={messages
                  .filter(({ sourceId }) => sourceId === message.id)
                  .map(({ quickFix }) => quickFix)}
                disabled={isWriting}
                onPick={(quickFix) => onQuickFix(message.id, quickFix)}
              />
            )}
          </section>
        ),
      )}
      {pendingQuestion && !live && <PendingQuestion question={pendingQuestion} />}
      {live && (
        <section aria-label="Answer" aria-busy className="flex flex-col gap-3">
          <QuickFixLabel id={live.quickFix} />
          {live.text ? (
            <AnswerText>{live.text}</AnswerText>
          ) : (
            <p className="animate-pulse text-muted-foreground">Sage AI is thinking…</p>
          )}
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
        {isWriting ? "Sage AI is writing an answer." : ""}
      </p>
      {/* The margin keeps the end clear of the pinned question box. */}
      <div ref={endRef} className="scroll-mb-60" />
    </div>
  );
}

/** A question on its way to the server, with the answer about to start. */
export function PendingQuestion({ question }: { question: string }) {
  return (
    <>
      <div className="ml-8 self-end rounded-xl bg-muted px-4 py-3 wrap-anywhere whitespace-pre-wrap">
        <span className="sr-only">You: </span>
        {question}
      </div>
      <p aria-busy className="animate-pulse text-muted-foreground">
        Sage AI is thinking…
      </p>
    </>
  );
}

function QuickFixLabel({ id }: { id: QuickFixId | null }) {
  const fix = findQuickFix(id);
  return fix ? <p className="text-sm font-medium text-muted-foreground">{fix.label}</p> : null;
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

function UsableQuestion({
  value,
  onMark,
}: {
  value: boolean | undefined;
  onMark: (usable: boolean) => Promise<{ error?: string }>;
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
          Thanks, this helps us improve answers.
        </p>
      )}
      <FormError>{error}</FormError>
    </div>
  );
}
