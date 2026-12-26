"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { TopicQuizButton } from "@/app/progress/topic-quiz-button";
import { FormError } from "@/components/form-message";
import { Button, buttonVariants } from "@/components/ui/button";
import { startAnswer } from "@/lib/answer-stream";
import type { PlanTask } from "@/lib/exam-plan";
import { cn } from "@/lib/utils";
import { learnTopicAction, setTaskDoneAction } from "./actions";

type Task = PlanTask & { topic: string; cardsDue: number; quizId: string | null };

/** What to do today. Finished tasks are ticked by themselves, or by the learner. */
export function TodayTasks({ tasks: saved }: { tasks: Task[] }) {
  const [tasks, tick] = useOptimistic(saved, (list, { id, done }: { id: number; done: boolean }) =>
    list.map((task) => (task.id === id ? { ...task, done } : task)),
  );
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();
  const left = tasks.filter(({ done }) => !done);

  // This page stays mounted but hidden while the learner reviews cards. The Back button shows it
  // as it was, so ask for the new ticks when it comes back.
  const router = useRouter();
  const wasHidden = useRef(false);
  useEffect(() => {
    if (wasHidden.current) router.refresh();
    return () => {
      wasHidden.current = true;
    };
  }, [router]);
  const minutes = left.reduce((sum, task) => sum + task.minutes, 0);

  function setDone(id: number, done: boolean) {
    setError(undefined);
    startTransition(async () => {
      tick({ id, done });
      try {
        const result = await setTaskDoneAction(id, done);
        if (result.error) setError(result.error);
      } catch {
        setError("Could not save that. Check your connection and try again.");
      }
    });
  }

  return (
    <section className="rounded-3xl bg-card p-5 shadow-soft">
      <h2 className="text-lg font-semibold">Today</h2>
      <p role="status" className="text-muted-foreground">
        {tasks.length === 0
          ? "Nothing planned today. Enjoy the rest."
          : left.length === 0
            ? "All done for today. Well done!"
            : `About ${minutes} minutes, in any order.`}
      </p>
      {tasks.length > 0 && (
        <ul className="mt-2 divide-y">
          {tasks.map((task) => (
            <li key={task.id} className="flex flex-col gap-3 py-3">
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={task.done}
                  onChange={(event) => setDone(task.id, event.target.checked)}
                  className="size-6 shrink-0 accent-primary"
                />
                <span className="flex min-w-0 flex-col">
                  <span className={cn("font-medium wrap-anywhere", task.done && "line-through")}>
                    {task.kind === "learn" ? "Learn" : "Practise"}: {task.topic}
                  </span>
                  <span className="text-sm text-muted-foreground">{task.minutes} minutes</span>
                </span>
              </label>
              {!task.done && <TaskButtons task={task} isNext={task.id === left[0].id} />}
            </li>
          ))}
        </ul>
      )}
      <FormError>{error}</FormError>
    </section>
  );
}

/** The next task has the main button; the others are quieter. */
function TaskButtons({ task, isNext }: { task: Task; isNext: boolean }) {
  const { topicId, topic, quizId, cardsDue } = task;
  if (quizId === null && cardsDue === 0) {
    return (
      <div className="pl-9">
        <LearnButton topicId={topicId} isNext={isNext} />
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2 pl-9">
      {quizId !== null && (
        <TopicQuizButton
          quizId={quizId}
          topic={topic}
          label="Take the quiz"
          variant={isNext ? undefined : "outline"}
        />
      )}
      {cardsDue > 0 && (
        <Link
          href={`/flashcards/review?topic=${topicId}`}
          className={cn(
            buttonVariants({
              variant: isNext && quizId === null ? "default" : "outline",
              size: "lg",
            }),
            "text-sm",
          )}
        >
          Review {cardsDue} {cardsDue === 1 ? "card" : "cards"}
        </Link>
      )}
    </div>
  );
}

/** Starts a chat about a topic. */
export function LearnButton({ topicId, isNext }: { topicId: number; isNext: boolean }) {
  const router = useRouter();
  const [failure, setFailure] = useState<{ error: string; upgrade?: boolean }>();
  const [pending, startTransition] = useTransition();

  function learn() {
    setFailure(undefined);
    startTransition(async () => {
      try {
        const result = await learnTopicAction(topicId);
        if ("error" in result) setFailure(result);
        else {
          startAnswer(result.chatId);
          router.push(`/chat/${result.chatId}`);
        }
      } catch {
        setFailure({ error: "Could not start. Check your connection and try again." });
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        size="lg"
        variant={isNext ? "default" : "outline"}
        className="text-sm"
        disabled={pending}
        onClick={learn}
      >
        {pending ? "Opening a chat…" : "Ask Sage to explain it"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Uses 1 question. Then tap <strong>Quiz me on this</strong> under the answer.
      </p>
      <FormError>{failure?.error}</FormError>
      {failure?.upgrade && (
        <Link href="/plans" className="py-1 text-sm underline underline-offset-4">
          See the plans
        </Link>
      )}
    </div>
  );
}
