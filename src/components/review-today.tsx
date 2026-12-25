import { LayersIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { listDecks } from "@/lib/cards";

/** "8 cards to review today", on the home page. Nothing when no card is due. */
export async function ReviewToday() {
  let due = 0;
  try {
    due = (await listDecks()).reduce((sum, deck) => sum + deck.due, 0);
  } catch (error) {
    // Only an extra on this page.
    console.error("Could not count the cards to review:", error);
  }
  if (due === 0) return null;
  return (
    <section
      aria-label="Review today"
      className="flex items-center gap-3 rounded-3xl bg-card p-3 pl-4 shadow-soft sm:pl-5"
    >
      <LayersIcon aria-hidden className="size-5 shrink-0 text-brand-text" />
      <p className="min-w-0 flex-1 font-medium">
        {due} {due === 1 ? "card" : "cards"} to review today
      </p>
      <Link href="/flashcards/review" className={buttonVariants({ size: "lg" })}>
        Review<span className="sr-only"> today&apos;s cards</span>
      </Link>
    </section>
  );
}
