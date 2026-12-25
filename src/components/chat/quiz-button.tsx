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
}: {
  source: QuizSource;
  onCounted?: (questionsLeft: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const [halfway, setHalfway] = useState(false);

  return (
    <>
      <Button
        size="lg"
        className="self-start text-sm"
        onPointerEnter={() => void loadQuiz()}
        onClick={() => {
          setOpened(true);
          setOpen(true);
        }}
      >
        <ListChecksIcon aria-hidden />
        {halfway ? "Continue the quiz" : "Quiz me on this"}
      </Button>
      {opened && (
        <QuizDialog
          source={source}
          open={open}
          onOpenChange={setOpen}
          onHalfway={setHalfway}
          onCounted={onCounted}
        />
      )}
    </>
  );
}
