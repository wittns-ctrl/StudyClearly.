import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { listChats, searchChats } from "@/lib/chats";
import { MAX_QUESTION_LENGTH } from "@/lib/questions";
import { ChatRow } from "./chat-row";
import { PendingLabel } from "./pending-label";
import { SearchForm } from "./search-form";

export const metadata: Metadata = { title: "My chats" };

const PAGE_SIZE = 30;
const MAX_SHOWN = 300;

export default function ChatsPage({ searchParams }: PageProps<"/chats">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">My chats</h1>
        <Link href="/" className={buttonVariants({ size: "lg" })}>
          New chat
        </Link>
      </div>
      <Suspense fallback={<p>Loading…</p>}>
        <ChatList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ChatList({ searchParams }: Pick<PageProps<"/chats">, "searchParams">) {
  await requireUser();
  const params = await searchParams;
  const query = (typeof params.q === "string" ? params.q : "").trim().slice(0, MAX_QUESTION_LENGTH);
  const requested = Number(params.n);
  const shown = Number.isInteger(requested)
    ? Math.min(Math.max(requested, PAGE_SIZE), MAX_SHOWN)
    : PAGE_SIZE;

  // One extra row shows whether there are more.
  const rows = query ? await searchChats(query, shown + 1) : await listChats(shown + 1);
  const chats = rows.slice(0, shown);
  const hasMore = rows.length > shown && shown < MAX_SHOWN;
  const more = new URLSearchParams({ ...(query && { q: query }), n: String(shown + PAGE_SIZE) });

  return (
    <div className="flex flex-col gap-4">
      <SearchForm query={query} maxLength={MAX_QUESTION_LENGTH} />
      {query && (
        <p role="status" className="text-sm text-muted-foreground">
          {chats.length === 0
            ? `No chats contain “${query}”.`
            : `${hasMore ? `More than ${chats.length}` : chats.length} ${
                chats.length === 1 ? "chat contains" : "chats contain"
              } “${query}”.`}{" "}
          <Link href="/chats" className="inline-block py-1 underline underline-offset-4">
            <PendingLabel>Show all chats</PendingLabel>
          </Link>
        </p>
      )}
      {!query && chats.length === 0 && (
        <p className="text-muted-foreground">
          No chats yet.{" "}
          <Link href="/" className="underline underline-offset-4">
            Ask your first question
          </Link>
          .
        </p>
      )}
      {chats.length > 0 && (
        <ul className="flex flex-col divide-y rounded-3xl bg-card px-4 shadow-soft">
          {chats.map((chat) => (
            <ChatRow
              key={`${chat.id}:${chat.title}`}
              chat={{ ...chat, snippet: chat.snippet && plainSnippet(chat.snippet) }}
            />
          ))}
        </ul>
      )}
      {hasMore && (
        <Link
          href={`/chats?${more}`}
          scroll={false}
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          <PendingLabel>Show more</PendingLabel>
        </Link>
      )}
    </div>
  );
}

/** Answers are Markdown with LaTeX, so drop the symbols that would show as clutter. */
function plainSnippet(text: string) {
  return text
    .replace(/\*\*|__|`+|\$+|^#+\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}
