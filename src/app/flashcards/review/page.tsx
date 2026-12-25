import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBand } from "@/components/page-band";
import { requireUser } from "@/lib/account";
import { listDueCards } from "@/lib/cards";
import { ReviewSession } from "./review-session";

export const metadata: Metadata = { title: "Review today" };

/** Short enough to finish in one go. Learners can carry on with more. */
const SESSION_SIZE = 20;

export default function ReviewPage({ searchParams }: PageProps<"/flashcards/review">) {
  return (
    <main className="flex w-full flex-1 flex-col pb-10">
      <PageBand compact width="max-w-xl">
        <h1 className="text-xl font-semibold sm:text-2xl">Review today</h1>
      </PageBand>
      <div className="mx-auto w-[calc(100%-2rem)] max-w-xl pt-4">
        <Suspense
          fallback={
            <p className="animate-pulse rounded-3xl bg-card p-5 text-muted-foreground shadow-soft">
              Loading…
            </p>
          }
        >
          <DueCards searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function DueCards({ searchParams }: Pick<PageProps<"/flashcards/review">, "searchParams">) {
  await requireUser();
  // From an exam plan: the cards of one topic.
  const topicId = Number((await searchParams).topic);
  const cards = await listDueCards(
    SESSION_SIZE + 1,
    Number.isSafeInteger(topicId) ? topicId : undefined,
  );
  // This page stays mounted when it is left, so new cards need a new session.
  const key = cards.map(({ id, reviews }) => `${id}.${reviews}`).join(" ");
  return (
    <ReviewSession
      key={key}
      cards={cards.slice(0, SESSION_SIZE)}
      hasMore={cards.length > SESSION_SIZE}
    />
  );
}
