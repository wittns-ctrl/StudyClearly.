"use client";

import { useEffect, useRef } from "react";

type Props = { messages: { id: number; role: "user" | "assistant"; content: string }[] };

export function MessageList({ messages }: Props) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  return (
    <div aria-live="polite" className="flex flex-1 flex-col gap-4">
      {messages.map(({ id, role, content }) => (
        <div
          key={id}
          className={
            role === "user"
              ? "ml-8 self-end rounded-xl bg-muted px-4 py-3 wrap-anywhere whitespace-pre-wrap"
              : "wrap-anywhere whitespace-pre-wrap"
          }
        >
          <span className="sr-only">{role === "user" ? "You: " : "Sage AI: "}</span>
          {content}
        </div>
      ))}
      {/* Placeholder until the answer engine (Unit 3) exists. It is never saved. */}
      {messages.at(-1)?.role === "user" && (
        <p className="text-muted-foreground">
          Sage AI cannot answer yet. Real answers are coming soon.
        </p>
      )}
      {/* The margin keeps the last message clear of the pinned question box. */}
      <div ref={endRef} className="scroll-mb-60" />
    </div>
  );
}
