import { ChevronLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnswerText } from "@/components/chat/answer-text";
import { QuizButton } from "@/components/chat/quiz-button";
import { LocalDate } from "@/components/local-date";
import { LoadingCard, PageBand } from "@/components/page-band";
import { isUuid } from "@/lib/chats";
import { ITEM_KINDS } from "@/lib/group";
import { CHILD_HELPLINE, loadGroupItem, requireGroupUser } from "@/lib/groups";
import { noteMarkdown } from "@/lib/note";
import { Cheers, CopyItem, ItemOptions } from "./item-actions";

export const metadata: Metadata = { title: "Shared with your group" };

export default function ItemPage({ params }: PageProps<"/groups/[groupId]/item/[itemId]">) {
  return (
    <main className="flex w-full flex-1 flex-col pb-10">
      <Suspense
        fallback={
          <PageBand compact>
            <LoadingCard />
          </PageBand>
        }
      >
        <Item params={params} />
      </Suspense>
    </main>
  );
}

async function Item({ params }: Pick<PageProps<"/groups/[groupId]/item/[itemId]">, "params">) {
  const user = await requireGroupUser();
  const { itemId } = await params;
  const item = isUuid(itemId) ? await loadGroupItem(user.id, itemId) : null;
  if (!item) notFound();
  const { shared } = item;
  return (
    <>
      <PageBand compact>
        <div className="flex flex-col gap-2.5">
          <Link
            href={`/groups/${item.groupId}`}
            className="flex items-center gap-1 self-start py-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeftIcon aria-hidden className="size-4 shrink-0" />
            <span className="wrap-anywhere">{item.group}</span>
          </Link>
          <h1 className="text-2xl font-semibold wrap-anywhere">{item.title}</h1>
          <p className="text-sm text-muted-foreground wrap-anywhere">
            {ITEM_KINDS[item.kind]} from {item.isMine ? "you" : item.by} ·{" "}
            <LocalDate iso={item.createdAt} />
          </p>
        </div>
      </PageBand>
      <div className="mx-auto flex w-[calc(100%-2rem)] max-w-3xl flex-col gap-4 pt-4">
        <section
          aria-label={ITEM_KINDS[item.kind]}
          className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-soft"
        >
          {shared.kind === "quiz" && (
            <>
              <p>
                {shared.content.questions.length} questions.{" "}
                {item.isMine
                  ? "The others can try them. You do not see their scores."
                  : "Trying it is free, and it counts for your own progress. The others do not see your score."}
              </p>
              {!item.isMine && (
                <QuizButton
                  source={{ groupItemId: item.id }}
                  label="Try the quiz"
                  title={item.title}
                />
              )}
            </>
          )}
          {shared.kind === "note" && <AnswerText>{noteMarkdown(shared.content.text)}</AnswerText>}
          {shared.kind === "cards" && (
            <ul className="flex flex-col divide-y">
              {shared.content.cards.map(({ front, back }, index) => (
                <li key={index} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
                  <div className="font-medium">
                    <AnswerText>{front}</AnswerText>
                  </div>
                  <AnswerText>{back}</AnswerText>
                </li>
              ))}
            </ul>
          )}
          {shared.kind !== "quiz" && !item.isMine && <CopyItem id={item.id} kind={shared.kind} />}
        </section>
        <Cheers id={item.id} cheers={item.cheers} isMine={item.isMine} />
        <ItemOptions
          id={item.id}
          groupId={item.groupId}
          title={item.title}
          canReport={!item.isMine}
          canRemove={item.isMine || item.isOwner}
          helpline={CHILD_HELPLINE}
        />
      </div>
    </>
  );
}
