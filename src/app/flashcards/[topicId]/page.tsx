import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PendingLabel } from "@/components/pending-label";
import { DownloadButton } from "@/components/download/download-button";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { getDeck } from "@/lib/cards";
import { findCategory } from "@/lib/categories";
import { CardItem } from "../card-item";

export const metadata: Metadata = { title: "Flashcards" };

const PAGE_SIZE = 50;
const MAX_SHOWN = 1_000;

export default function DeckPage({ params, searchParams }: PageProps<"/flashcards/[topicId]">) {
  return (
    <BandPage
      title="Flashcards"
      aside={
        <Link href="/flashcards" className={buttonVariants({ variant: "outline", size: "lg" })}>
          All topics
        </Link>
      }
    >
      <Suspense fallback={<LoadingCard />}>
        <Deck params={params} searchParams={searchParams} />
      </Suspense>
    </BandPage>
  );
}

async function Deck({ params, searchParams }: PageProps<"/flashcards/[topicId]">) {
  await requireUser();
  const [{ topicId }, { n }] = await Promise.all([params, searchParams]);
  const id = Number(topicId);
  if (!Number.isSafeInteger(id)) notFound();
  const requested = Number(n);
  const shown = Number.isInteger(requested)
    ? Math.min(Math.max(requested, PAGE_SIZE), MAX_SHOWN)
    : PAGE_SIZE;
  // One extra card shows whether there are more.
  const deck = await getDeck(id, shown + 1);
  if (!deck) notFound();
  const cards = deck.cards.slice(0, shown);

  return (
    <>
      <section className="rounded-3xl bg-card p-5 shadow-soft">
        <h2 className="text-lg font-semibold wrap-anywhere">{deck.name}</h2>
        <p className="text-sm text-muted-foreground">
          {findCategory(deck.category)?.label ?? "General"}
        </p>
        {cards.length > 0 && (
          <DownloadButton
            source={{ type: "cards", topicId: id }}
            label="Download these cards"
            className="mt-3"
          />
        )}
        {cards.length === 0 && <p className="mt-3">There are no cards left in this topic.</p>}
      </section>
      {cards.length > 0 && (
        <ul aria-label="Cards" className="flex flex-col gap-3">
          {cards.map((card) => (
            <CardItem key={`${card.id}:${card.front}:${card.back}`} card={card} />
          ))}
        </ul>
      )}
      {deck.cards.length > shown && shown < MAX_SHOWN && (
        <Link
          href={`/flashcards/${id}?n=${shown + PAGE_SIZE}`}
          scroll={false}
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          <PendingLabel>Show more</PendingLabel>
        </Link>
      )}
    </>
  );
}
