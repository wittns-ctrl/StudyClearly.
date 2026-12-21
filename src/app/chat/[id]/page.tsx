import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/account";
import { getChat } from "@/lib/chats";
import { ChatView } from "./chat-view";

export const metadata: Metadata = { title: "Chat" };

export default function ChatPage({ params }: PageProps<"/chat/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 pt-4">
      <h1 className="sr-only">Chat</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <SavedChat params={params} />
      </Suspense>
    </main>
  );
}

async function SavedChat({ params }: Pick<PageProps<"/chat/[id]">, "params">) {
  const { id } = await params;
  await requireUser();
  const chat = await getChat(id);
  if (!chat) notFound();
  return <ChatView chat={chat} />;
}
