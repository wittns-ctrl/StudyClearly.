"use client";

import { useState } from "react";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { useChange } from "@/components/use-change";
import { newId } from "@/lib/quiz-client";
import { giveQuizAction } from "../../actions";

export function GiveQuiz({
  classId,
  quizId,
  name,
}: {
  classId: string;
  quizId: string;
  /** Of the class. */
  name: string;
}) {
  // Kept while trying again, so that a lost reply does not give it twice.
  const [id, setId] = useState<string | null>(null);
  const { error, isBusy, run } = useChange();
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft">
      <p className="text-sm text-muted-foreground">
        It is free for your learners. You see who finished it, and the answers and score of each
        learner’s first try.
      </p>
      <FormError>{error}</FormError>
      <Button
        size="lg"
        className="h-auto min-h-11 whitespace-normal"
        disabled={isBusy}
        onClick={() => {
          const chosen = id ?? newId();
          setId(chosen);
          run(() => giveQuizAction(classId, chosen, quizId));
        }}
      >
        {isBusy ? "Checking…" : `Give it to ${name}`}
      </Button>
    </section>
  );
}
