"use client";

import { ArrowRightIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CategoryId } from "@/lib/categories";
import { CategoryField } from "./category-field";

export const EXAMPLES: Record<CategoryId, string[]> = {
  general: [
    "How do I make a study plan for my exams?",
    "What is the difference between a fact and an opinion?",
    "Why do we forget things so quickly?",
    "How can I take better notes in class?",
  ],
  mathematics: [
    "How do I solve x² − 5x + 6 = 0?",
    "Draw the graph of y = x² − 4 and explain it.",
    "What does the slope of a line mean?",
    "How do I add fractions with different denominators?",
  ],
  sciences: [
    "Why is the sky blue?",
    "Draw a diagram of the water cycle.",
    "What is the difference between speed and velocity?",
    "How do vaccines work?",
  ],
  languages: [
    "When do I use “has been” and “had been”?",
    "How do I write a strong introduction for an essay?",
    "What is a metaphor? Give me examples.",
    "How do I summarise a long text?",
  ],
  humanities_history: [
    "What caused the First World War?",
    "Make a timeline of African independence.",
    "What does supply and demand mean?",
    "How does a law get made?",
  ],
  computer_science: [
    "Explain Python loops with an example.",
    "What is the difference between a list and a dictionary?",
    "Write a simple web page with a button.",
    "What does an if statement do?",
  ],
};

/**
 * The page where a chat begins. The question box keeps its place in the tree when the chat
 * starts, so what the learner typed survives if the question is refused.
 */
export function ChatStart({
  started,
  hero,
  band,
  messages,
  form,
  children,
}: {
  started: boolean;
  /** The top of the page before the chat starts. */
  hero: React.ReactNode;
  /** The top of the page once it has. */
  band: React.ReactNode;
  messages: React.ReactNode;
  form: React.ReactNode;
  /** Shown under the question box until the chat starts. */
  children: React.ReactNode;
}) {
  return (
    <>
      {started ? band : hero}
      <div
        className={cn(
          "relative mx-auto flex w-[calc(100%-2rem)] flex-col gap-6",
          started ? "max-w-3xl flex-1 pt-6" : "-mt-20 max-w-4xl pb-10",
        )}
      >
        {started && messages}
        {form}
        {!started && children}
      </div>
    </>
  );
}

/** The subjects, with example questions for the chosen one. */
export function SubjectPicker({
  value,
  onChange,
  onExample,
}: {
  value: CategoryId;
  onChange: (value: CategoryId) => void;
  /** Puts an example in the question box. */
  onExample: (question: string) => void;
}) {
  return (
    <>
      <CategoryField value={value} onChange={onChange} />
      <section className="flex flex-col gap-1 rounded-3xl bg-card p-4 shadow-soft sm:p-5">
        <h2 className="text-sm font-medium text-muted-foreground">Try asking</h2>
        <ul className="flex flex-col divide-y">
          {EXAMPLES[value].map((question) => (
            <li key={question}>
              <button
                type="button"
                onClick={() => onExample(question)}
                className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg py-2 text-left text-sm font-medium outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {question}
                <ArrowRightIcon
                  aria-hidden
                  className="size-4 shrink-0 text-brand transition-transform group-hover:translate-x-0.5"
                />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
