"use client";

import { ClockIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { WithoutCanvas } from "@/components/canvas/canvas-context";
import { AnswerText } from "@/components/chat/answer-text";
import { Choices, useFocusOnMount } from "@/components/chat/quiz-parts";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { requestMock } from "@/lib/mock-client";
import { clock, type OpenQuestion } from "@/lib/mock-exam";
import { MAX_SHORT_ANSWER_LENGTH, type QuizAnswer } from "@/lib/quiz";
import { cn } from "@/lib/utils";
import { useSavedAnswers } from "./use-saved-answers";

const CARD = "rounded-3xl bg-card p-5 shadow-soft";
const BUSY_WAIT_MS = 3_000;
const MAX_BUSY_WAITS = 40;

type Props = {
  mockId: string;
  title: string;
  minutes: number;
  questions: OpenQuestion[];
  saved: QuizAnswer[];
  begun: boolean;
  /** Null without the clock. */
  secondsLeft: number | null;
};

/** An exam that is not handed in yet. */
export function MockExam(props: Props) {
  const { mockId, title, minutes, questions } = props;
  const [begun, setBegun] = useState(props.begun);
  const [secondsLeft, setSecondsLeft] = useState(props.secondsLeft);
  const [starting, setStarting] = useState<"timed" | "untimed" | null>(null);
  const [error, setError] = useState<string>();

  async function begin(timed: boolean) {
    setError(undefined);
    setStarting(timed ? "timed" : "untimed");
    const reply = await requestMock({ action: "clock", mockId, timed });
    setStarting(null);
    if ("error" in reply) return setError(reply.error);
    setSecondsLeft(timed ? minutes * 60 : null);
    setBegun(true);
  }

  if (begun) return <Paper {...props} secondsLeft={secondsLeft} />;
  return (
    <section className={cn(CARD, "flex flex-col gap-4")}>
      <div>
        <h2 className="text-lg font-semibold wrap-anywhere">{title}</h2>
        <p className="text-muted-foreground">
          {questions.length} questions · {minutes} minutes with the clock
        </p>
      </div>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        <li>Answer in any order. You can skip a question and come back.</li>
        <li>Your answers are saved as you go. The clock keeps running if you leave.</li>
        <li>You see the answers after you hand it in.</li>
      </ul>
      <FormError>{error}</FormError>
      <div className="flex flex-col gap-2">
        <Button size="lg" disabled={starting !== null} onClick={() => void begin(true)}>
          {starting === "timed" ? "Starting…" : "Start with the clock"}
        </Button>
        <Button
          size="lg"
          variant="outline"
          disabled={starting !== null}
          onClick={() => void begin(false)}
        >
          {starting === "untimed" ? "Starting…" : "Start without the clock"}
        </Button>
      </div>
    </section>
  );
}

function Paper({ mockId, title, questions, saved, secondsLeft }: Props) {
  const router = useRouter();
  const { answers, setAnswer, saving, stopSaving, saveAgain } = useSavedAnswers(mockId, saved);
  const [index, setIndex] = useState(() => Math.max(saved.indexOf(null), 0));
  const [moved, setMoved] = useState(false);
  const { left, turnOff } = useClock(secondsLeft);
  const [timeUpSeen, setTimeUpSeen] = useState(false);
  const [handingIn, setHandingIn] = useState(false);
  const [failure, setFailure] = useState<{ error: string; canSkip: boolean } | null>(null);
  const open = answers.flatMap((answer, number) => (answer === null ? [number + 1] : []));
  const isLast = index === questions.length - 1;

  function goTo(next: number) {
    setIndex(next);
    setMoved(true);
  }

  async function stopClock() {
    turnOff();
    setTimeUpSeen(true);
    await requestMock({ action: "clock", mockId, timed: false });
  }

  async function handIn(unmarked = false) {
    setTimeUpSeen(true);
    setFailure(null);
    if (open.length === questions.length) {
      return setFailure({ error: "Answer at least one question first.", canSkip: false });
    }
    setHandingIn(true);
    stopSaving();
    for (let waits = 0; ; waits += 1) {
      const reply = await requestMock({ action: "finish", mockId, answers, unmarked });
      if (!("error" in reply)) return router.refresh();
      if (reply.code !== "busy" || waits === MAX_BUSY_WAITS) {
        setFailure({ error: reply.error, canSkip: true });
        return setHandingIn(false);
      }
      await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
    }
  }

  if (handingIn) {
    return (
      <p role="status" className={cn(CARD, "animate-pulse py-10 text-center")}>
        Marking your exam…
      </p>
    );
  }
  return (
    <WithoutCanvas>
      <section aria-label={title} className={cn(CARD, "flex flex-col gap-5")}>
        <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
          <p>
            Question {index + 1} of {questions.length}
          </p>
          {left !== null && <Clock left={left} onTurnOff={() => void stopClock()} />}
        </div>
        <QuestionField
          key={index}
          question={questions[index]}
          answer={answers[index]}
          onAnswer={(answer) => setAnswer(index, answer)}
          onEnter={() => !isLast && goTo(index + 1)}
          takeFocus={moved}
        />
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="lg"
            disabled={index === 0}
            onClick={() => goTo(index - 1)}
          >
            Back
          </Button>
          {isLast ? (
            <HandIn open={open} onHandIn={() => void handIn()} />
          ) : (
            <Button
              size="lg"
              variant={answers[index] === null ? "outline" : "default"}
              onClick={() => goTo(index + 1)}
            >
              {answers[index] === null ? "Skip" : "Next"}
            </Button>
          )}
        </div>
        <div className="flex min-h-5 flex-col gap-3">
          <p role="status" className="text-sm text-muted-foreground">
            {saving === "saving" && "Saving…"}
            {saving === "saved" && "Your answers are saved."}
          </p>
          {saving === "failed" && (
            <div className="flex flex-col items-start gap-2">
              <FormError>
                Your last answers are not saved yet. Check your connection, and keep this page open.
              </FormError>
              <Button variant="outline" size="lg" onClick={saveAgain}>
                Save again
              </Button>
            </div>
          )}
          {failure && (
            <div className="flex flex-col items-start gap-2">
              <FormError>{failure.error}</FormError>
              {failure.canSkip && (
                <>
                  <Button size="lg" onClick={() => void handIn()}>
                    Hand in again
                  </Button>
                  <Button variant="outline" size="lg" onClick={() => void handIn(true)}>
                    Leave out what AI must mark
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </section>

      <nav aria-label="All questions" className={cn(CARD, "flex flex-col gap-4")}>
        <div>
          <h2 className="font-medium">All questions</h2>
          <p className="text-sm text-muted-foreground">
            {questions.length - open.length} of {questions.length} answered
          </p>
        </div>
        <ol className="grid grid-cols-5 gap-2 sm:grid-cols-10">
          {questions.map((_, number) => {
            const isAnswered = answers[number] !== null;
            return (
              <li key={number}>
                <button
                  type="button"
                  aria-label={`Question ${number + 1}, ${isAnswered ? "answered" : "no answer yet"}`}
                  aria-current={number === index ? "step" : undefined}
                  onClick={() => goTo(number)}
                  className={cn(
                    "h-11 w-full cursor-pointer rounded-xl border text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60 aria-[current]:border-2 aria-[current]:border-foreground",
                    isAnswered && "bg-brand-soft text-brand-text",
                  )}
                >
                  {number + 1}
                </button>
              </li>
            );
          })}
        </ol>
        {!isLast && <HandIn open={open} onHandIn={() => void handIn()} variant="outline" />}
      </nav>

      <Dialog open={left === 0 && !timeUpSeen} onOpenChange={() => setTimeUpSeen(true)}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Time is up</DialogTitle>
            <DialogDescription>
              You answered {questions.length - open.length} of {questions.length} questions. Hand it
              in now, or finish without the clock.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <DialogClose render={<Button size="lg" />} onClick={() => void handIn()}>
              Hand in and see my score
            </DialogClose>
            <DialogClose
              render={<Button variant="outline" size="lg" />}
              onClick={() => void stopClock()}
            >
              Keep going without the clock
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </WithoutCanvas>
  );
}

/** Counts down by the real time, because phones slow down timers of hidden pages. */
function useClock(secondsLeft: number | null) {
  const [left, setLeft] = useState(secondsLeft);
  const end = useRef<number | null>(null);
  const isOn = left !== null;
  useEffect(() => {
    if (!isOn) return;
    end.current ??= Date.now() + (secondsLeft ?? 0) * 1000;
    const tick = () => setLeft(Math.max(0, Math.round((end.current! - Date.now()) / 1000)));
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [isOn, secondsLeft]);
  return { left, turnOff: () => setLeft(null) };
}

function Clock({ left, onTurnOff }: { left: number; onTurnOff: () => void }) {
  // Read out only twice, not every second.
  const spoken = left <= 60 ? "1 minute left" : left <= 300 ? "5 minutes left" : "";
  return (
    <div className="flex items-center gap-1">
      <ClockIcon aria-hidden className="size-4" />
      <span role="timer" aria-label="Time left" className="font-medium tabular-nums">
        {clock(left)}
      </span>
      <span role="status" className="sr-only">
        {left > 0 && spoken}
      </span>
      <Button variant="ghost" size="lg" className="px-3 text-sm" onClick={onTurnOff}>
        Turn off<span className="sr-only"> the clock</span>
      </Button>
    </div>
  );
}

function QuestionField({
  question,
  answer,
  onAnswer,
  onEnter,
  takeFocus,
}: {
  question: OpenQuestion;
  answer: QuizAnswer;
  onAnswer: (answer: QuizAnswer) => void;
  onEnter: () => void;
  /** Not when the page opens. */
  takeFocus: boolean;
}) {
  const id = useId();
  const [text, setText] = useState(typeof answer === "string" ? answer : "");
  return (
    <>
      <Heading id={`${id}-question`} takeFocus={takeFocus}>
        <AnswerText>{question.question}</AnswerText>
      </Heading>
      {question.type === "choice" ? (
        <Choices
          name={`${id}-choice`}
          labelledBy={`${id}-question`}
          choices={question.choices}
          value={typeof answer === "number" ? answer : null}
          onChange={onAnswer}
        />
      ) : (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-answer`} className="text-sm text-muted-foreground">
            Your answer
          </label>
          <Input
            id={`${id}-answer`}
            aria-describedby={`${id}-question`}
            value={text}
            maxLength={MAX_SHORT_ANSWER_LENGTH}
            autoComplete="off"
            className="h-11 text-base"
            onChange={(event) => {
              setText(event.target.value);
              onAnswer(event.target.value.trim() || null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) onEnter();
            }}
          />
        </div>
      )}
    </>
  );
}

function Heading({
  takeFocus,
  ...props
}: {
  takeFocus: boolean;
  id: string;
  children: React.ReactNode;
}) {
  const Tag = takeFocus ? FocusedHeading : "div";
  return <Tag tabIndex={-1} className="scroll-mt-40 font-medium outline-none" {...props} />;
}

function FocusedHeading(props: React.ComponentProps<"div">) {
  const ref = useFocusOnMount<HTMLDivElement>();
  return <div ref={ref} {...props} />;
}

function HandIn({
  open,
  onHandIn,
  variant,
}: {
  /** The questions without an answer. */
  open: number[];
  onHandIn: () => void;
  variant?: "outline";
}) {
  return (
    <ConfirmDialog
      trigger={
        <Button size="lg" variant={variant}>
          Hand in
        </Button>
      }
      title="Hand in your exam?"
      description={
        open.length === 0
          ? "You answered every question. You cannot change your answers afterwards."
          : `No answer yet: ${open.length === 1 ? "question" : "questions"} ${open.join(", ")}. You cannot change your answers afterwards.`
      }
      cancelLabel="Keep working"
    >
      <DialogClose render={<Button size="lg" />} onClick={onHandIn}>
        Hand in and see my score
      </DialogClose>
    </ConfirmDialog>
  );
}
