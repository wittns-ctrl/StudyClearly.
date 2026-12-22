"use client";

import Link from "next/link";
import { useState } from "react";
import { CategoryTile } from "@/components/category-tile";
import { FormError } from "@/components/form-message";
import { CATEGORIES } from "@/lib/categories";
import { ChatActions } from "./chat-actions";
import { LocalDate } from "@/components/local-date";

export type ChatRowData = {
  id: string;
  title: string;
  category: string;
  lastUsedAt: string;
  snippet?: string;
};

/** One past chat. Renames and deletions show at once and are undone if they fail. */
export function ChatRow({ chat }: { chat: ChatRowData }) {
  const [title, setTitle] = useState(chat.title);
  const [isDeleted, setIsDeleted] = useState(false);
  const [error, setError] = useState<string>();
  if (isDeleted) return null;

  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex items-start gap-2">
        <Link href={`/chat/${chat.id}`} className="flex min-w-0 flex-1 gap-3 py-1">
          <CategoryTile category={chat.category} className="mt-0.5" />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="font-medium wrap-anywhere">{title}</span>
            <span className="text-sm text-muted-foreground">
              {CATEGORIES.find(({ id }) => id === chat.category)?.label ?? "General"} ·{" "}
              <LocalDate iso={chat.lastUsedAt} />
            </span>
            {chat.snippet && (
              <span className="line-clamp-2 text-sm text-muted-foreground wrap-anywhere">
                …{chat.snippet}…
              </span>
            )}
          </span>
        </Link>
        <ChatActions
          chatId={chat.id}
          title={title}
          onRename={(next) => {
            const before = title;
            setError(undefined);
            setTitle(next);
            return (failure) => {
              setTitle(before);
              setError(failure);
            };
          }}
          onDelete={() => {
            setError(undefined);
            setIsDeleted(true);
            return (failure) => {
              setIsDeleted(false);
              setError(failure);
            };
          }}
        />
      </div>
      <FormError>{error}</FormError>
    </li>
  );
}
