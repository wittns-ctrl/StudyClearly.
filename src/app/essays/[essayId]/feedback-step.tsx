"use client";

import { useState } from "react";
import { Failure } from "@/components/chat/study-failure";
import { Button } from "@/components/ui/button";
import { canGetFeedback, type EssayText } from "@/lib/essay";
import type { Reviewed } from "@/lib/essays";
import type { Coaching } from "./essay-view";

type Show = (quote: string) => boolean;

/** What works, what to improve and what got better. Sage gives no grade. */
export function FeedbackStep({
  reviewed,
  text: { draft, question },
  coaching: { busy, failure },
  onAsk,
  onShow,
  onWrite,
}: {
  reviewed: Reviewed | null;
  /** The draft as it is now. */
  text: EssayText;
  coaching: Coaching;
  onAsk: () => void;
  onShow: Show;
  onWrite: () => void;
}) {
  const isNew = !reviewed || reviewed.draft !== draft || reviewed.question !== question.trim();
  // A refusal says nothing about a draft that was changed since.
  const problem =
    failure?.action === "feedback" &&
    (failure.failure.code !== "refused" || failure.draft === draft)
      ? failure.failure
      : null;

  if (busy === "feedback") {
    return (
      <p className="animate-pulse py-8 text-center text-muted-foreground">
        Sage is reading your draft…
      </p>
    );
  }
  if (!canGetFeedback(draft) && !reviewed) {
    return (
      <>
        <Intro />
        <Button size="lg" className="self-start" onClick={onWrite}>
          Write a few sentences first
        </Button>
      </>
    );
  }

  const askAgain = (
    <div className="flex flex-col gap-3">
      {problem ? (
        <Failure failure={problem} />
      ) : (
        <p className="text-sm text-muted-foreground">This uses one of today&apos;s questions.</p>
      )}
      {/* Asking again about a refused text would use up another question. */}
      {problem?.code === "refused" ? (
        <Button size="lg" className="self-start" onClick={onWrite}>
          Change my draft
        </Button>
      ) : (
        <Button size="lg" className="self-start" disabled={busy !== null} onClick={onAsk}>
          {problem ? "Try again" : reviewed ? "Get new feedback" : "Get feedback"}
        </Button>
      )}
    </div>
  );
  if (!reviewed) {
    return (
      <>
        <Intro />
        {askAgain}
      </>
    );
  }

  const { better, strengths, points, language } = reviewed.feedback;
  return (
    <>
      {isNew && canGetFeedback(draft) && (
        <section className="flex flex-col gap-2 rounded-2xl bg-brand-soft p-4">
          <h2 className="font-medium">You changed your draft</h2>
          <p className="text-sm">The feedback below is about the text before.</p>
          {askAgain}
        </section>
      )}
      {better.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">What got better</h2>
          <ul className="flex list-disc flex-col gap-1 pl-6">
            {better.map((each, index) => (
              <li key={index}>{each}</li>
            ))}
          </ul>
        </section>
      )}
      {strengths.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">What works well</h2>
          <ul className="flex flex-col gap-3">
            {strengths.map(({ quote, note }, index) => (
              <li key={index} className="flex flex-col gap-1.5">
                {quote && <Quote>{quote}</Quote>}
                <p>{note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">
          {points.length === 1 ? "What to improve" : `${points.length} things to improve`}
        </h2>
        <ol className="flex flex-col gap-3">
          {points.map(({ quote, title, why, ask, example }, index) => (
            <li key={index} className="flex flex-col items-start gap-2 rounded-2xl border p-4">
              <h3 className="font-medium">
                {index + 1}. {title}
              </h3>
              {quote && <Quote>{quote}</Quote>}
              <p>{why}</p>
              <p className="font-medium">{ask}</p>
              {example && (
                <details className="self-stretch">
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm underline underline-offset-4">
                    Show an example about something else
                  </summary>
                  <p className="rounded-xl bg-muted p-3 text-sm">{example}</p>
                </details>
              )}
              {quote && <ShowButton quote={quote} onShow={onShow} />}
            </li>
          ))}
        </ol>
      </section>
      {language.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Spelling and grammar</h2>
          <ul className="flex flex-col gap-3">
            {language.map(({ quote, rule }, index) => (
              <li key={index} className="flex flex-col items-start gap-2 rounded-2xl border p-4">
                <Quote>{quote}</Quote>
                <p>{rule}</p>
                <ShowButton quote={quote} onShow={onShow} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-sm text-muted-foreground">
        Sage can be wrong. It is your text, so you decide what to change.
      </p>
      {!isNew && (
        <Button size="lg" className="self-start" onClick={onWrite}>
          Improve my draft
        </Button>
      )}
    </>
  );
}

function Intro() {
  return (
    <div className="flex flex-col gap-1.5">
      <h2 className="text-lg font-semibold">Feedback on your draft</h2>
      <p className="text-muted-foreground">
        Sage says what works well and shows up to 3 things to improve. You correct the text
        yourself. There is no grade.
      </p>
    </div>
  );
}

function Quote({ children }: { children: string }) {
  return (
    <blockquote className="self-stretch border-l-2 border-brand pl-3 text-muted-foreground wrap-anywhere">
      {children}
    </blockquote>
  );
}

function ShowButton({ quote, onShow }: { quote: string; onShow: Show }) {
  const [isGone, setIsGone] = useState(false);
  return isGone ? (
    <p role="status" className="text-sm text-muted-foreground">
      You have changed this part already.
    </p>
  ) : (
    <Button
      variant="outline"
      size="lg"
      className="text-sm"
      onClick={() => setIsGone(!onShow(quote))}
    >
      Go to this part<span className="sr-only">: {quote}</span>
    </Button>
  );
}
