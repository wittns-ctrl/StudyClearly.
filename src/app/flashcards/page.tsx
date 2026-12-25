import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CategoryTile } from "@/components/category-tile";
import { LocalDate } from "@/components/local-date";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { listDecks } from "@/lib/cards";
import { findCategory } from "@/lib/categories";
import { noon } from "@/lib/flashcards";

export const metadata: Metadata = { title: "Flashcards" };

export default function FlashcardsPage() {
  return (
    <BandPage title="Flashcards">
      <Suspense fallback={<LoadingCard />}>
        <Decks />
      </Suspense>
    </BandPage>
  );
}

async function Decks() {
  await requireUser();
  const decks = await listDecks();
  if (decks.length === 0) {
    return (
      <section className="flex flex-col items-start gap-3 rounded-3xl bg-card p-5 shadow-soft">
        <h2 className="font-medium">No cards yet</h2>
        <p className="text-muted-foreground">
          Open a chat and tap <strong>Make flashcards</strong> at the end of it. Sage turns the key
          ideas into cards, then brings each one back when it is time to see it again.
        </p>
        <Link href="/chats" className={buttonVariants({ size: "lg" })}>
          Go to my chats
        </Link>
      </section>
    );
  }

  const due = decks.reduce((sum, deck) => sum + deck.due, 0);
  return (
    <>
      <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-soft sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Review today</h2>
          <p className="text-muted-foreground">
            {due > 0 ? (
              `${due} ${due === 1 ? "card is" : "cards are"} waiting for you.`
            ) : (
              <>
                All done for today. The next cards come back on{" "}
                <LocalDate iso={noon(decks[0].nextDue)} />.
              </>
            )}
          </p>
        </div>
        {due > 0 && (
          <Link href="/flashcards/review" className={buttonVariants({ size: "lg" })}>
            Start reviewing
          </Link>
        )}
      </section>
      <section className="rounded-3xl bg-card px-5 pt-5 pb-2 shadow-soft">
        <h2 className="font-medium">Your topics</h2>
        <ul className="mt-1 divide-y">
          {decks.map((deck) => (
            <li key={deck.topicId}>
              <Link
                href={`/flashcards/${deck.topicId}`}
                className="flex items-center gap-3 rounded-xl py-3 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
              >
                <CategoryTile category={deck.category} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium wrap-anywhere">{deck.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {findCategory(deck.category)?.label ?? "General"} · {deck.cards}{" "}
                    {deck.cards === 1 ? "card" : "cards"}
                  </span>
                </span>
                {deck.due > 0 && (
                  <span className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand-text">
                    {deck.due} due
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
