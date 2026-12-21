"use client";

import Link from "next/link";
import { AdjustButton } from "@/components/chat/adjust-button";
import { MessageList } from "@/components/chat/message-list";
import { QuestionForm } from "@/components/chat/question-form";
import { buttonVariants } from "@/components/ui/button";
import { findCategory } from "@/lib/categories";
import type { Chat } from "@/lib/chats";
import { adjustChat, askInChat } from "./actions";

export function ChatView({ chat }: { chat: Chat }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {findCategory(chat.category)?.label ?? "General"}
        </p>
        <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
          New chat
        </Link>
      </div>
      <MessageList messages={chat.messages} />
      <QuestionForm
        pinned
        onAsk={(question) => askInChat(chat.id, question)}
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
