"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { FormError } from "@/components/form-message";
import { Button, buttonVariants } from "@/components/ui/button";
import { requestCards, type CardRequest } from "@/lib/card-client";
import { nextReview, RATINGS, waitLabel, type Rating, type ReviewCard } from "@/lib/flashcards";

const AnswerText = dynamic(() =>
  import("@/components/chat/answer-text").then((module) => module.AnswerText),
);

type Review = Extract<CardRequest, { action: "review" }>;

/** Shows the due cards one by one. Cards marked "Again" come back at the end. */
export function ReviewSession({ cards, hasMore }: { cards: ReviewCard[]; hasMore: boolean }) {
  const router = useRouter();
  const [queue, setQueue] = useState(cards);
  const [step, setStep] = useState(0);
  const [isShown, setIsShown] = useState(false);
  const [unsaved, setUnsaved] = useState<Review[]>([]);
  const [saveError, setSaveError] = useState<string>();
  const [isLoading, startLoading] = useTransition();
  // Reviews are sent one after another, so a card's second review never overtakes its first.
  const sending = useRef(Promise.resolve());
  const questionRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  const card = queue.at(0);
  const isDone = !card;

  useEffect(() => {
    if (step === 0) return;
    if (isDone) doneRef.current?.focus();
    else questionRef.current?.focus();
  }, [step, isDone]);
  useEffect(() => {
    if (!isShown) return;
    answerRef.current?.focus({ preventScroll: true });
    answerRef.current?.scrollIntoView({ block: "nearest" });
  }, [isShown]);

  function send(review: Review) {
    sending.current = sending.current.then(async () => {
      const result = await requestCards(review);
      if (!("error" in result)) return;
      setSaveError(result.error);
      setUnsaved((current) => [...current, review]);
    });
  }

  function rate(rating: Rating) {
    if (!card) return;
    send({ action: "review", cardId: card.id, reviews: card.reviews, rating });
    const again =
      rating === "again"
        ? [{ ...card, ...nextReview(card, rating), reviews: card.reviews + 1 }]
        : [];
    setQueue([...queue.slice(1), ...again]);
    setIsShown(false);
    setStep(step + 1);
  }

  if (cards.length === 0) {
    return (
      <section className="flex flex-col items-start gap-3 rounded-3xl bg-card p-5 shadow-soft">
        <h2 className="text-lg font-semibold">Nothing to review right now</h2>
        <p className="text-muted-foreground">
          Your cards come back here when it is time to see them again.
        </p>
        <Link href="/flashcards" className={buttonVariants({ size: "lg" })}>
          See my flashcards
        </Link>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {card ? (
        <section className="flex flex-col gap-5 rounded-3xl bg-card p-5 shadow-soft">
          <p role="status" className="text-sm text-muted-foreground">
            {queue.length === 1 ? "Last card" : `${queue.length} cards left`}
          </p>
          <div
            ref={questionRef}
            tabIndex={-1}
            className="flex min-h-28 flex-col justify-center text-lg font-medium outline-none"
          >
            <AnswerText>{card.front}</AnswerText>
          </div>
          {isShown ? (
            <>
              <div
                ref={answerRef}
                tabIndex={-1}
                role="group"
                aria-label="Answer"
                className="scroll-mb-40 rounded-2xl bg-brand-soft p-4 outline-none"
              >
                <AnswerText>{card.back}</AnswerText>
              </div>
              <div role="group" aria-label="How well did you remember it?">
                <p aria-hidden className="mb-2 text-sm text-muted-foreground">
                  How well did you remember it?
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {RATINGS.map(({ id, label }) => {
                    const wait = waitLabel(nextReview(card, id).intervalDays);
                    return (
                      <Button
                        key={id}
                        variant={id === "good" ? "default" : "outline"}
                        size="lg"
                        className="h-14 flex-col gap-0 rounded-2xl px-1 text-sm"
                        onClick={() => rate(id)}
                      >
                        {label}
                        <span className="sr-only">, see it again: </span>
                        <span className="text-xs font-normal">{wait}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <Button size="lg" onClick={() => setIsShown(true)}>
              Show the answer
            </Button>
          )}
        </section>
      ) : (
        <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 text-center shadow-soft">
          <div>
            <h2 ref={doneRef} tabIndex={-1} className="text-2xl font-semibold outline-none">
              Well done!
            </h2>
            <p className="mt-1 text-muted-foreground">
              You reviewed {cards.length} {cards.length === 1 ? "card" : "cards"}. Each one comes
              back when it is time.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {hasMore && (
              <Button
                size="lg"
                disabled={isLoading}
                onClick={() =>
                  startLoading(async () => {
                    await sending.current;
                    router.refresh();
                  })
                }
              >
                {isLoading ? "Loading…" : "Review more cards"}
              </Button>
            )}
            <Link
              href="/flashcards"
              className={buttonVariants({ variant: hasMore ? "outline" : "default", size: "lg" })}
            >
              Back to flashcards
            </Link>
          </div>
        </section>
      )}
      {unsaved.length > 0 && (
        <div className="flex flex-col items-start gap-2 rounded-3xl bg-card p-5 shadow-soft">
          <FormError>
            {unsaved.length === 1 ? "One review was" : `${unsaved.length} reviews were`} not saved.{" "}
            {saveError}
          </FormError>
          <Button
            variant="outline"
            size="lg"
            onClick={() => {
              setUnsaved([]);
              unsaved.forEach(send);
            }}
          >
            Save again
          </Button>
        </div>
      )}
    </div>
  );
}
