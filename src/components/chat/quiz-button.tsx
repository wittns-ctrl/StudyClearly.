"use client";

import { ListChecksIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { QuizSource } from "@/lib/quiz-client";

const loadQuiz = () => import("./quiz-dialog");
const QuizDialog = dynamic(() => loadQuiz().then((module) => module.QuizDialog), { ssr: false });

/** "Quiz me on this", under an answer. A quiz that is closed halfway can be continued. */
export function QuizButton({
  source,
  onCounted,
  onFinished,
  label = "Quiz me on this",
  title,
  variant,
  disabled,
}: {
  source: QuizSource;
  onCounted?: (questionsLeft: number | null) => void;
  /** Called when the learner closes the quiz after finishing it. */
  onFinished?: () => void;
  label?: string;
  /** The dialog's title until the quiz has loaded. */
  title?: string;
  variant?: "default" | "outline";
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const [halfway, setHalfway] = useState(false);
  const [finished, setFinished] = useState(false);

  return (
    <>
      <Button
        size="lg"
        variant={variant}
        disabled={disabled}
        className="self-start text-sm"
        onPointerEnter={() => void loadQuiz()}
        onClick={() => {
          setOpened(true);
          setOpen(true);
        }}
      >
        <ListChecksIcon aria-hidden />
        {halfway ? "Continue the quiz" : label}
      </Button>
      {opened && (
        <QuizDialog
          source={source}
          open={open}
          title={title}
          onOpenChange={(isOpen) => {
            setOpen(isOpen);
            if (isOpen || !finished) return;
            setFinished(false);
            onFinished?.();
          }}
          onHalfway={(isHalfway) => {
            setHalfway(isHalfway);
            if (!isHalfway) setFinished(true);
          }}
          onCounted={onCounted}
        />
      )}
    </>
  );
}
