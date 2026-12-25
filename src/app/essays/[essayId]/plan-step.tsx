"use client";

import { useId } from "react";
import { Failure } from "@/components/chat/study-failure";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_IDEA_LENGTH, type EssayPart } from "@/lib/essay";
import type { Coaching } from "./essay-view";

/** The coach asks, the learner answers, and the ideas get an order. */
export function PlanStep({
  questions,
  answers,
  order,
  coaching: { busy, failure },
  onAnswer,
  onAsk,
  onWrite,
}: {
  questions: string[] | null;
  answers: string[];
  order: EssayPart[] | null;
  coaching: Coaching;
  onAnswer: (index: number, answer: string) => void;
  onAsk: (action: "plan" | "order") => void;
  onWrite: () => void;
}) {
  const id = useId();
  const problem = (action: "plan" | "order") =>
    failure?.action === action && <Failure failure={failure.failure} />;

  if (!questions) {
    return (
      <>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-lg font-semibold">Find your ideas</h2>
          <p className="text-muted-foreground">
            Sage asks you a few short questions. Your answers become your plan.
          </p>
        </div>
        {problem("plan") || (
          <p className="text-sm text-muted-foreground">
            This uses one of today&apos;s questions, once for this essay.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="lg" disabled={busy !== null} onClick={() => onAsk("plan")}>
            {busy === "plan" ? "Thinking of questions…" : "Help me plan"}
          </Button>
          <Button variant="outline" size="lg" onClick={onWrite}>
            I have a plan already
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-lg font-semibold">Your ideas</h2>
        <p className="text-muted-foreground">
          Short notes are enough. Put each idea on its own line.
        </p>
      </div>
      {questions.map((question, index) => (
        <div key={index} className="flex flex-col gap-2">
          <Label htmlFor={`${id}-${index}`} className="leading-snug wrap-anywhere">
            {question}
          </Label>
          <Textarea
            id={`${id}-${index}`}
            value={answers[index] ?? ""}
            onChange={(event) => onAnswer(index, event.target.value)}
            maxLength={MAX_IDEA_LENGTH}
          />
        </div>
      ))}
      {problem("order")}
      <Button
        size="lg"
        variant={order ? "outline" : "default"}
        className="self-start"
        disabled={busy !== null}
        onClick={() => onAsk("order")}
      >
        {busy === "order" ? "Ordering…" : order ? "Order them again" : "Put my ideas in order"}
      </Button>
      {order && (
        <section className="flex flex-col gap-3 border-t pt-4">
          <h2 className="text-lg font-semibold">Your plan</h2>
          <PlanParts parts={order} />
        </section>
      )}
    </>
  );
}

/** The learner's own ideas in an order, with something to think about in each part. */
export function PlanParts({ parts }: { parts: EssayPart[] }) {
  return (
    <ol className="flex flex-col gap-4">
      {parts.map(({ name, ideas, tip }, index) => (
        <li key={index} className="flex flex-col gap-1 wrap-anywhere">
          <p className="font-medium">
            {index + 1}. {name}
          </p>
          {ideas.length > 0 && (
            <ul className="list-disc pl-6">
              {ideas.map((idea, place) => (
                <li key={place}>{idea}</li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">{tip}</p>
        </li>
      ))}
    </ol>
  );
}
