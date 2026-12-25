"use client";

import { CheckIcon, MinusIcon, XIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { AnswerText } from "./answer-text";

// Shared by quizzes and mock exams.

/** Moves the keyboard and screen reader to something new on the screen. */
export function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => ref.current?.focus(), []);
  return ref;
}

/** The choices of a question. `right` shows the marks and ends the choosing. */
export function Choices({
  name,
  labelledBy,
  choices,
  value,
  onChange,
  right = null,
}: {
  name: string;
  labelledBy: string;
  choices: string[];
  value: number | null;
  onChange: (choice: number) => void;
  right?: number | null;
}) {
  const isChecked = right !== null;
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex flex-col gap-2">
      {choices.map((option, number) => {
        const isRight = number === right;
        const isMistake = isChecked && number === value && !isRight;
        return (
          <label
            key={option}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-xl border bg-card px-3 py-2 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
              !isChecked && "cursor-pointer has-checked:border-brand has-checked:bg-brand-soft",
              isRight && "border-brand bg-brand-soft",
              isMistake && "border-destructive/60 bg-destructive/10",
            )}
          >
            <input
              type="radio"
              name={name}
              checked={value === number}
              disabled={isChecked}
              // Browsers leave drawn formulas out of a label's name.
              aria-label={option.includes("$") ? option.replaceAll("$", "") : undefined}
              onChange={() => onChange(number)}
              className="size-4 shrink-0 accent-brand-text outline-none"
            />
            <span className="min-w-0 flex-1">
              <AnswerText>{option}</AnswerText>
            </span>
            {isRight && <CheckIcon aria-label="Right answer" className="size-5 shrink-0" />}
            {isMistake && <XIcon aria-label="Your answer" className="size-5 shrink-0" />}
          </label>
        );
      })}
    </div>
  );
}

export function MarkIcon({ correct }: { correct: boolean | null }) {
  const Icon = correct ? CheckIcon : MinusIcon;
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full",
        correct ? "bg-primary text-primary-foreground" : "bg-card text-foreground",
      )}
    >
      <Icon className="size-4" />
    </span>
  );
}
