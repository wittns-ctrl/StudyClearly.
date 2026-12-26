"use client";

import { useId, useState } from "react";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { clearAfterSubmit } from "@/lib/clear-form";
import { ESSAY_KINDS, MAX_TASK_LENGTH, type EssayText } from "@/lib/essay";

export type Task = Pick<EssayText, "kind" | "question">;

/** What the learner has to write. */
export function TaskForm({
  start,
  label,
  busyLabel = label,
  isBusy = false,
  error,
  onSubmit,
}: {
  /** The saved task, to change it. */
  start?: Task;
  label: string;
  busyLabel?: string;
  isBusy?: boolean;
  error?: string;
  onSubmit: (task: Task) => void;
}) {
  const id = useId();
  const [kind, setKind] = useState(start?.kind ?? "essay");
  const [question, setQuestion] = useState(start?.question ?? "");
  const [isMissing, setIsMissing] = useState(false);

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (isBusy) return;
        setIsMissing(!question.trim());
        if (question.trim()) onSubmit({ kind, question: question.trim() });
        if (!start) clearAfterSubmit(event);
      }}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">What will you write?</legend>
        <div className="flex flex-wrap gap-2">
          {ESSAY_KINDS.map((option) => (
            <label
              key={option.id}
              className="flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-medium has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-text has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name={`${id}-kind`}
                checked={kind === option.id}
                onChange={() => setKind(option.id)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-question`}>What is the task?</Label>
        <Textarea
          id={`${id}-question`}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={MAX_TASK_LENGTH}
          placeholder="Should every school have a garden?"
          aria-describedby={`${id}-help`}
          aria-invalid={isMissing || undefined}
          className="min-h-24"
        />
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          Copy the question from your teacher, or write your own.
        </p>
      </div>
      <FormError>{isMissing ? "Write the task first." : error}</FormError>
      <Button type="submit" size="lg" className="self-start" disabled={isBusy}>
        {isBusy ? busyLabel : label}
      </Button>
    </form>
  );
}
