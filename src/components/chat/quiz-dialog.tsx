"use client";

import { CheckIcon, MinusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { use, useEffect, useId, useRef, useState } from "react";
import { WithoutCanvas } from "@/components/canvas/canvas-context";
import { DownloadButton } from "@/components/download/download-button";
import { Notice } from "@/components/form-message";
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
import {
  givenAnswer,
  markLocally,
  MAX_SHORT_ANSWER_LENGTH,
  QUIZ_LENGTH,
  rightAnswer,
  scoreMessage,
  scoreOf,
  type Quiz,
  type QuizAnswer,
  type QuizMark,
  type QuizQuestion,
} from "@/lib/quiz";
import {
  newId,
  requestQuiz,
  type StudyFailure,
  type QuizSource,
  type UploadSource,
} from "@/lib/quiz-client";
import { cn } from "@/lib/utils";
import { AnswerText } from "./answer-text";
import { CloseContext, Failure } from "./study-failure";
import { forgetIfUsed, uploadForStudy } from "./upload-file";

const BUSY_WAIT_MS = 3_000;
const MAX_BUSY_WAITS = 40;

type Phase = "intro" | "sending" | "writing" | "question" | "result";
/** One go at the quiz. */
type Attempt = { id: string; index: number; answers: QuizAnswer[]; marks: QuizMark[] };

const newAttempt = (): Attempt => ({ id: newId(), index: 0, answers: [], marks: [] });

export function QuizDialog({
  source,
  open,
  onOpenChange,
  title = "Quiz me on this",
  onHalfway,
  onCounted,
}: {
  source: QuizSource;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Shown until the quiz has loaded. */
  title?: string;
  /** Called with true once a quiz is under way, and false when it is finished. */
  onHalfway: (halfway: boolean) => void;
  onCounted?: (questionsLeft: number | null) => void;
}) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [attempt, setAttempt] = useState<Attempt>(newAttempt);
  const [failure, setFailure] = useState<StudyFailure | null>(null);
  const isGuest = "guest" in source;

  async function start() {
    setFailure(null);
    let from: Exclude<QuizSource, { file: File }> | UploadSource;
    if ("file" in source) {
      setPhase("sending");
      const upload = await uploadForStudy(source.file);
      if ("error" in upload) {
        setFailure(upload);
        setPhase("intro");
        return;
      }
      from = { ...upload, category: source.category };
    } else {
      from = source;
    }
    setPhase("writing");
    for (let waits = 0; ; waits += 1) {
      const result = await requestQuiz({ action: "start", ...from });
      if ("file" in source) forgetIfUsed(source.file, result);
      if (!("error" in result)) {
        setQuiz(result.quiz);
        setPhase("question");
        onHalfway(true);
        onCounted?.(result.questionsLeft);
        return;
      }
      // Another tab is writing this quiz; look again shortly.
      if (result.code !== "busy" || waits === MAX_BUSY_WAITS) {
        setFailure(result);
        setPhase("intro");
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain text-base sm:max-w-lg">
        <WithoutCanvas>
          <CloseContext value={() => onOpenChange(false)}>
            <DialogHeader>
              <DialogTitle className="text-lg leading-snug wrap-anywhere">
                {quiz?.topic ? `Quiz: ${quiz.topic}` : title}
              </DialogTitle>
              <DialogDescription className={quiz ? "sr-only" : undefined}>
                {QUIZ_LENGTH} quick questions
                {"quizId" in source
                  ? ""
                  : "file" in source
                    ? " about this file"
                    : " about this answer"}
                , with help after each one.
              </DialogDescription>
            </DialogHeader>
            {phase === "intro" && (
              <div className="flex flex-col gap-4">
                {failure ? (
                  <Failure failure={failure} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {isGuest
                      ? "A quiz uses one of your guest questions. Guest quizzes are not saved."
                      : "quizId" in source
                        ? "You already have this quiz, so taking it is free."
                        : "file" in source
                          ? "This uses one of today's questions. Sage deletes the file afterwards. The quiz stays in your progress."
                          : "A new quiz uses one of today's questions. Taking it again is free."}
                  </p>
                )}
                {failure?.code !== "limit" && failure?.code !== "refused" && (
                  <Button size="lg" onClick={() => void start()}>
                    {failure ? "Try again" : "Start the quiz"}
                  </Button>
                )}
              </div>
            )}
            {(phase === "sending" || phase === "writing") && (
              <p role="status" className="animate-pulse py-6 text-center text-muted-foreground">
                {phase === "sending" ? "Sending your file…" : "Writing your quiz…"}
              </p>
            )}
            {phase === "question" && quiz && (
              <QuestionStep
                key={`${attempt.id} ${attempt.index}`}
                quiz={quiz}
                source={source}
                attempt={attempt}
                onNext={(answer, mark) => {
                  const isLast = attempt.index === quiz.questions.length - 1;
                  setAttempt({
                    ...attempt,
                    index: attempt.index + (isLast ? 0 : 1),
                    answers: [...attempt.answers, answer],
                    marks: [...attempt.marks, mark],
                  });
                  if (isLast) {
                    setPhase("result");
                    onHalfway(false);
                  }
                }}
              />
            )}
            {phase === "result" && quiz && (
              <Result
                key={attempt.id}
                quiz={quiz}
                source={source}
                attempt={attempt}
                onAgain={() => {
                  setAttempt(newAttempt());
                  setPhase("question");
                  onHalfway(true);
                }}
              />
            )}
          </CloseContext>
        </WithoutCanvas>
      </DialogContent>
    </Dialog>
  );
}

/** Moves the keyboard and screen reader to something new on the screen. */
function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => ref.current?.focus(), []);
  return ref;
}

const optionClass =
  "flex min-h-11 items-center gap-3 rounded-xl border bg-card px-3 py-2 has-focus-visible:ring-3 has-focus-visible:ring-ring/50";

function QuestionStep({
  quiz,
  source,
  attempt,
  onNext,
}: {
  quiz: Quiz;
  source: QuizSource;
  attempt: Attempt;
  onNext: (answer: QuizAnswer, mark: QuizMark) => void;
}) {
  const id = useId();
  const { index } = attempt;
  const question = quiz.questions[index];
  const total = quiz.questions.length;
  const [choice, setChoice] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [checked, setChecked] = useState<{ answer: QuizAnswer; mark: QuizMark } | null>(null);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<{ failure: StudyFailure; answer: string } | null>(null);
  const headingRef = useFocusOnMount<HTMLDivElement>();
  const feedbackRef = useRef<HTMLDivElement>(null);
  const isChecked = checked !== null;

  // On a small screen the feedback can be below the edge.
  useEffect(() => {
    if (isChecked) feedbackRef.current?.scrollIntoView({ block: "nearest" });
  }, [isChecked]);

  const answer = question.type === "choice" ? choice : text.trim() || null;

  async function check() {
    if (checking || answer === null) return;
    const correct = markLocally(question, answer);
    if (correct !== null) return setChecked({ answer, mark: { correct, note: "" } });

    setChecking(true);
    setProblem(null);
    const typed = String(answer);
    const result = await requestQuiz(
      "guest" in source
        ? {
            action: "mark",
            guest: true,
            preferences: source.preferences,
            question,
            answer: typed,
          }
        : { action: "mark", quizId: quiz.id!, attemptId: attempt.id, index, answer: typed },
    );
    setChecking(false);
    if ("error" in result) setProblem({ failure: result, answer: typed });
    else setChecked({ answer: typed, mark: result });
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        // This form is inside the page of the chat, whose own forms must not hear it.
        event.stopPropagation();
        if (checked) onNext(checked.answer, checked.mark);
        else void check();
      }}
    >
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Question {index + 1} of {total}
        </p>
        <div aria-hidden className="flex gap-1">
          {quiz.questions.map((_, step) => (
            <span
              key={step}
              className={cn("h-1.5 flex-1 rounded-full", step <= index ? "bg-brand" : "bg-muted")}
            />
          ))}
        </div>
      </div>
      <div
        ref={headingRef}
        id={`${id}-question`}
        tabIndex={-1}
        className="font-medium outline-none"
      >
        <AnswerText>{question.question}</AnswerText>
      </div>

      {question.type === "choice" ? (
        <div role="radiogroup" aria-labelledby={`${id}-question`} className="flex flex-col gap-2">
          {question.choices.map((option, number) => {
            const isRight = isChecked && number === question.answer;
            const isMistake = isChecked && number === choice && !isRight;
            return (
              <label
                key={option}
                className={cn(
                  optionClass,
                  !isChecked && "cursor-pointer has-checked:border-brand has-checked:bg-brand-soft",
                  isRight && "border-brand bg-brand-soft",
                  isMistake && "border-destructive/60 bg-destructive/10",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-choice`}
                  checked={choice === number}
                  disabled={isChecked}
                  // Browsers leave drawn formulas out of a label's name.
                  aria-label={option.includes("$") ? option.replaceAll("$", "") : undefined}
                  onChange={() => setChoice(number)}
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
      ) : (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-answer`} className="text-sm text-muted-foreground">
            Your answer
          </label>
          <Input
            id={`${id}-answer`}
            aria-describedby={`${id}-question`}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MAX_SHORT_ANSWER_LENGTH}
            readOnly={isChecked || checking}
            autoComplete="off"
            className="h-11 text-base"
          />
        </div>
      )}

      <div ref={feedbackRef} role="status" className="scroll-mb-24">
        {checking && <p className="animate-pulse text-muted-foreground">Checking…</p>}
        {checked && <Feedback question={question} {...checked} />}
      </div>
      {problem && !checked && <Failure failure={problem.failure} />}

      <div className="flex flex-col gap-2">
        {/* One button for both steps, so that the keyboard stays on it. */}
        <Button type="submit" size="lg" disabled={!checked && answer === null}>
          {checked ? (index === total - 1 ? "See my score" : "Next question") : "Check my answer"}
        </Button>
        {!checked && (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            disabled={checking}
            onClick={() =>
              setChecked(
                problem
                  ? { answer: problem.answer, mark: { correct: null, note: "" } }
                  : { answer: null, mark: { correct: false, note: "" } },
              )
            }
          >
            {problem ? "Skip marking and show the answer" : "I don't know yet"}
          </Button>
        )}
      </div>
    </form>
  );
}

function Feedback({
  question,
  answer,
  mark,
}: {
  question: QuizQuestion;
  answer: QuizAnswer;
  mark: QuizMark;
}) {
  const title = mark.correct
    ? "That's right!"
    : mark.correct === null
      ? "Compare your answer with this one"
      : answer === null
        ? "No problem. Here is the answer"
        : "Not quite";
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-muted p-4">
      <p className="flex items-center gap-2 font-semibold">
        <MarkIcon correct={mark.correct} />
        {title}
      </p>
      {mark.note && <AnswerText>{mark.note}</AnswerText>}
      {!(mark.correct && question.type === "choice") && (
        <div>
          <span className="text-sm text-muted-foreground">Answer</span>
          <AnswerText>{rightAnswer(question)}</AnswerText>
        </div>
      )}
      <AnswerText>{question.explanation}</AnswerText>
    </div>
  );
}

function MarkIcon({ correct }: { correct: boolean | null }) {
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

function Result({
  quiz,
  source,
  attempt,
  onAgain,
}: {
  quiz: Quiz;
  source: QuizSource;
  attempt: Attempt;
  onAgain: () => void;
}) {
  const { answers, marks } = attempt;
  const { score, total } = scoreOf(marks);
  const isGuest = "guest" in source;
  const close = use(CloseContext);
  const [saving, setSaving] = useState<"saving" | "saved" | "failed">("saving");
  const [review, setReview] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [failure, setFailure] = useState<StudyFailure | null>(null);
  const headingRef = useFocusOnMount<HTMLParagraphElement>();
  const reviewRef = useRef<HTMLDivElement>(null);

  const mistakes = quiz.questions.flatMap((question, index) =>
    marks[index].correct === false ? [{ question, answer: answers[index] }] : [],
  );

  // Safe to repeat: the server keeps the first result of an attempt.
  async function save() {
    const result = await requestQuiz({
      action: "finish",
      quizId: quiz.id!,
      attemptId: attempt.id,
      answers,
    });
    setSaving("error" in result ? "failed" : "saved");
    return "error" in result ? result : null;
  }
  const saveOnce = useRef(false);
  useEffect(() => {
    if (isGuest || saveOnce.current) return;
    saveOnce.current = true;
    void save();
  });

  async function explain() {
    setExplaining(true);
    setFailure(null);
    const problem = !isGuest && saving !== "saved" ? await save() : null;
    const result =
      problem ??
      (await requestQuiz(
        isGuest
          ? { action: "review", guest: true, preferences: source.preferences, mistakes }
          : { action: "review", quizId: quiz.id!, attemptId: attempt.id },
      ));
    setExplaining(false);
    if ("error" in result) return setFailure(result);
    setReview(result.review);
  }
  useEffect(() => {
    if (review) reviewRef.current?.focus();
  }, [review]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-1 rounded-2xl bg-brand-soft p-5 text-center">
        <p ref={headingRef} tabIndex={-1} className="text-3xl font-semibold outline-none">
          {score} out of {total}
        </p>
        <p>{scoreMessage(score, total)}</p>
        {total < marks.length && (
          <p className="text-sm">Answers that could not be marked are left out.</p>
        )}
      </div>

      {review ? (
        <div
          ref={reviewRef}
          tabIndex={-1}
          aria-label="What you got wrong, explained"
          role="group"
          className="outline-none"
        >
          <AnswerText>{review}</AnswerText>
        </div>
      ) : (
        explaining && (
          <p role="status" className="animate-pulse text-muted-foreground">
            Sage is writing an explanation…
          </p>
        )
      )}
      {failure && <Failure failure={failure} />}

      <div className="flex flex-col gap-2">
        {mistakes.length > 0 && !review && (
          <Button size="lg" disabled={explaining} onClick={() => void explain()}>
            Explain what I got wrong
          </Button>
        )}
        <Button
          size="lg"
          variant={mistakes.length > 0 && !review ? "outline" : "default"}
          onClick={onAgain}
        >
          Try again
        </Button>
        <DownloadButton
          label="Download this quiz"
          source={
            quiz.id
              ? { type: "quiz", quizId: quiz.id }
              : { type: "guest-quiz", topic: quiz.topic, questions: quiz.questions }
          }
        />
        <DialogClose render={<Button variant="ghost" size="lg" />}>
          {"quizId" in source || "file" in source ? "Done" : "Back to the chat"}
        </DialogClose>
      </div>

      <details>
        <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">
          Show all questions and answers
        </summary>
        <ol className="flex flex-col gap-3 pt-2">
          {quiz.questions.map((question, index) => (
            <li key={index} className="flex gap-3 rounded-2xl border p-3">
              <MarkIcon correct={marks[index].correct} />
              <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
                <span className="sr-only">{markLabel(marks[index].correct)}</span>
                <AnswerText>{question.question}</AnswerText>
                {!marks[index].correct && (
                  <div>
                    <span className="text-muted-foreground">You answered</span>
                    <AnswerText>{givenAnswer(question, answers[index]) ?? "Skipped"}</AnswerText>
                  </div>
                )}
                <div>
                  <span className="text-muted-foreground">Answer</span>
                  <AnswerText>{rightAnswer(question)}</AnswerText>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </details>

      {isGuest ? (
        <Notice>
          This result is not saved.{" "}
          <Link href="/signup" onClick={close} className="underline underline-offset-4">
            Sign up free
          </Link>{" "}
          to keep your next ones.
        </Notice>
      ) : (
        <div role="status" className="text-sm text-muted-foreground">
          {saving === "saving" && "Saving your result…"}
          {saving === "saved" && "Your result is saved."}
          {saving === "failed" && (
            <span className="flex flex-wrap items-center gap-2">
              Your result could not be saved.
              <Button
                variant="outline"
                size="lg"
                className="text-sm"
                onClick={() => {
                  setSaving("saving");
                  void save();
                }}
              >
                Save again
              </Button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

const markLabel = (correct: boolean | null) =>
  correct ? "Right." : correct === null ? "Not marked." : "Not right yet.";
