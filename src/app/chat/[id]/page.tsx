import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import { PageBand } from "@/components/page-band";
import { requireUser } from "@/lib/account";
import { provider } from "@/lib/ai/answer";
import { MODELS } from "@/lib/ai/settings";
import { getChat } from "@/lib/chats";
import { ChatView } from "./chat-view";

export const metadata: Metadata = { title: "Chat" };

export default function ChatPage({ params }: PageProps<"/chat/[id]">) {
  return (
    <main className="flex w-full flex-1 flex-col">
      <Suspense
        fallback={
          <PageBand compact>
            <p className="animate-pulse text-muted-foreground">Loading…</p>
          </PageBand>
        }
      >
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
  // Ready for the next question.
  after(() => provider.connect?.());
  return <ChatView chat={chat} canMakePictures={MODELS.pictures.length > 0} />;
}
