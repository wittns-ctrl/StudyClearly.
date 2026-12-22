import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { CategoryTile } from "@/components/category-tile";
import { LocalDate } from "@/components/local-date";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getUser } from "@/lib/account";
import { findCategory } from "@/lib/categories";
import { listChats, type ChatSummary } from "@/lib/chats";
import { MAX_QUESTION_LENGTH } from "@/lib/questions";

const SHOWN = 10;

/** Recent chats, beside the home and chat pages on very wide screens. */
export async function HistoryPanel() {
  const user = await getUser();
  if (!user) return null;
  let chats: ChatSummary[];
  try {
    chats = await listChats(SHOWN);
  } catch (error) {
    // An extra on the page, so it must never stop a chat from opening.
    console.error("Could not load recent chats:", error);
    return null;
  }
  return (
    <aside
      aria-label="Recent chats"
      className="sticky top-3 my-3 mr-3 hidden h-[calc(100dvh-1.5rem)] w-80 shrink-0 flex-col gap-4 rounded-3xl bg-card p-4 shadow-soft xl:flex"
    >
      <h2 className="px-1 pt-1 text-lg font-semibold">Recent chats</h2>
      <form role="search" action="/chats" className="relative">
        <SearchIcon
          aria-hidden
          className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          name="q"
          type="search"
          aria-label="Search my chats"
          placeholder="Search my chats"
          maxLength={MAX_QUESTION_LENGTH}
          className="rounded-full pl-10 text-sm"
        />
      </form>
      {chats.length === 0 ? (
        <p className="flex-1 px-1 text-sm text-muted-foreground">
          Your chats will appear here after your first question.
        </p>
      ) : (
        <ul className="-mx-1 flex flex-1 flex-col gap-0.5 overflow-y-auto">
          {chats.map((chat) => (
            <li key={chat.id}>
              <Link
                href={`/chat/${chat.id}`}
                className="flex items-center gap-3 rounded-2xl p-2 hover:bg-muted"
              >
                <CategoryTile category={chat.category} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{chat.title}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {findCategory(chat.category)?.label ?? "General"} ·{" "}
                    <LocalDate iso={chat.lastUsedAt} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/chats" className={buttonVariants({ size: "lg" })}>
        See all chats
      </Link>
    </aside>
  );
}
