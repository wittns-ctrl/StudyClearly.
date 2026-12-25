import { ChevronLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { listDecks } from "@/lib/cards";
import { isUuid } from "@/lib/chats";
import { MAX_SHARED_CARDS } from "@/lib/group";
import { listOwnQuizzes, loadGroup, requireGroupUser } from "@/lib/groups";
import { listNotes } from "@/lib/notes";
import { ShareList, type Choice } from "./share-list";

export const metadata: Metadata = { title: "Share with your group" };

const SHOWN_NOTES = 50;

export default function SharePage({ params }: PageProps<"/groups/[groupId]/share">) {
  return (
    <BandPage title="Share">
      <Suspense fallback={<LoadingCard />}>
        <Choices params={params} />
      </Suspense>
    </BandPage>
  );
}

async function Choices({ params }: Pick<PageProps<"/groups/[groupId]/share">, "params">) {
  const user = await requireGroupUser();
  const { groupId } = await params;
  const [group, quizzes, decks, notes] = await Promise.all([
    isUuid(groupId) ? loadGroup(user.id, groupId) : null,
    listOwnQuizzes(),
    listDecks(),
    listNotes({}, SHOWN_NOTES),
  ]);
  if (group?.status !== "member") notFound();
  const choices: Record<"quiz" | "cards" | "note", Choice[]> = {
    quiz: quizzes.map(({ id, title, createdAt }) => ({ id, title, date: createdAt })),
    cards: decks.map(({ topicId, name, cards }) => ({
      id: String(topicId),
      title: name,
      about:
        cards > MAX_SHARED_CARDS
          ? `The newest ${MAX_SHARED_CARDS} of ${cards} cards`
          : `${cards} ${cards === 1 ? "card" : "cards"}`,
    })),
    note: notes.map(({ id, title, updatedAt }) => ({ id, title, date: updatedAt })),
  };
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-soft">
      <Link
        href={`/groups/${group.id}`}
        className="flex items-center gap-1 self-start py-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeftIcon aria-hidden className="size-4" />
        <span className="wrap-anywhere">{group.name}</span>
      </Link>
      <ShareList groupId={group.id} myName={group.myName} choices={choices} />
    </section>
  );
}
