"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { Message } from "@/lib/chats";
import { asksForFile, type FileSource } from "@/lib/files/request";

const DownloadDialog = dynamic(() =>
  import("./download-dialog").then((module) => module.DownloadDialog),
);

/** Answers that taught something. Refusals have no links, and are not worth a file. */
export const isTeaching = ({ role, links }: Message) => role === "assistant" && links.length > 0;

/**
 * Lets learners type "give me this as a PDF". `open` shows the download window and returns true
 * if a message asks for that, so it is not sent as a question. Render `dialog` anywhere.
 */
export function useFileRequest(
  messages: Message[],
  toSource: (messageId: number | null) => FileSource,
  /** Asks the question after all. */
  onAsk: (question: string) => void,
) {
  const [request, setRequest] = useState<{
    question: string;
    format: "pdf" | "word";
    source: FileSource;
  } | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  function open(question: string): boolean {
    const asked = asksForFile(question);
    const last = messages.findLast(isTeaching);
    if (!asked || !last) return false;
    setRequest({ question, format: asked.format, source: toSource(asked.whole ? null : last.id) });
    setIsOpen(true);
    return true;
  }

  const dialog = request && (
    <DownloadDialog
      source={request.source}
      format={request.format}
      open={isOpen}
      onOpenChange={setIsOpen}
      onAskInstead={() => {
        setIsOpen(false);
        onAsk(request.question);
      }}
    />
  );
  return { open, dialog };
}
