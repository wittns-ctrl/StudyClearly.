"use client";

import { Tabs } from "@base-ui/react/tabs";
import { ChevronLeftIcon, PencilIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useId, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DownloadButton } from "@/components/download/download-button";
import { FormError } from "@/components/form-message";
import { PageBand } from "@/components/page-band";
import { SaveBar } from "@/components/save-bar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAutoSave } from "@/components/use-auto-save";
import { countWords, findKind, findQuote, MAX_DRAFT_LENGTH, type EssayText } from "@/lib/essay";
import { requestCoach, type CoachRequest } from "@/lib/essay-client";
import type { Essay } from "@/lib/essays";
import type { StudyFailure } from "@/lib/quiz-client";
import { deleteEssayAction } from "../actions";
import { TaskForm } from "../task-form";
import { FeedbackStep } from "./feedback-step";
import { PlanParts, PlanStep } from "./plan-step";
import { scrollToText } from "./scroll-to-text";

const STEPS = [
  { id: "plan", label: "Plan" },
  { id: "write", label: "Write" },
  { id: "feedback", label: "Feedback" },
] as const;
type Step = (typeof STEPS)[number]["id"];

const CARD = "flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-soft outline-none sm:p-5";
const NEARLY_FULL = 1_000;

/** What the coach is doing now, or why it could not. */
export type Coaching = {
  busy: CoachRequest["action"] | null;
  /** `draft` is the text that it was about. */
  failure: { action: CoachRequest["action"]; failure: StudyFailure; draft: string } | null;
};

export function EssayView({ essay }: { essay: Essay }) {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const [isLoading, startLoading] = useTransition();
  return (
    <Workspace
      key={round}
      essay={essay}
      isLoading={isLoading}
      // Shows the text that another screen saved.
      onNewest={() =>
        startLoading(() => {
          router.refresh();
          setRound(round + 1);
        })
      }
    />
  );
}

function Workspace({
  essay,
  isLoading,
  onNewest,
}: {
  essay: Essay;
  isLoading: boolean;
  onNewest: () => void;
}) {
  const id = useId();
  const router = useRouter();
  const { saver, saving } = useAutoSave<EssayText>("/api/essays", essay.id, essay.version);
  const [text, setText] = useState<EssayText>(() => ({
    kind: essay.kind,
    question: essay.question,
    draft: essay.draft,
    answers: essay.answers,
  }));
  const [step, setStep] = useState<Step>(() => (essay.draft.trim() ? "write" : "plan"));
  const [coaching, setCoaching] = useState<Coaching>({ busy: null, failure: null });
  const [isChangingTask, setIsChangingTask] = useState(false);
  const [isKeeping, setIsKeeping] = useState(false);
  const [isDeleting, startDeleting] = useTransition();
  const [isReady, setIsReady] = useState(false);
  const [problem, setProblem] = useState<string>();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const left = MAX_DRAFT_LENGTH - text.draft.length;
  const words = countWords(text.draft);

  function change(part: Partial<EssayText>) {
    const next = { ...text, ...part };
    setText(next);
    saver.change(next);
  }

  /** The coach reads what is saved, so that comes first. */
  async function ask(action: CoachRequest["action"]) {
    if (coaching.busy) return;
    setCoaching({ busy: action, failure: null });
    setIsReady(false);
    // The button goes away with the answer. Keyboard users stay in the same place.
    if (action !== "order") panel.current?.focus({ preventScroll: true });
    const reply = (await saver.flush())
      ? await requestCoach({ action, essayId: saver.id })
      : ({
          code: "failed",
          error: "Your last words are not saved yet. Check your connection and try again.",
        } as const);
    if ("error" in reply) {
      setCoaching({ busy: null, failure: { action, failure: reply, draft: text.draft } });
      return;
    }
    // Until the page has the result, it still says that Sage is working.
    startTransition(() => {
      router.refresh();
      setIsReady(true);
      setCoaching({ busy: null, failure: null });
    });
  }

  function goTo(next: Step) {
    setStep(next);
    window.scrollTo({ top: 0 });
  }

  /** Opens the draft at some words. False if the learner has changed them. */
  function show(quote: string): boolean {
    const place = findQuote(text.draft, quote);
    if (!place) return false;
    flushSync(() => setStep("write"));
    const field = textarea.current;
    if (!field) return true;
    field.focus({ preventScroll: true });
    field.setSelectionRange(place.start, place.end);
    scrollToText(field, place.start);
    return true;
  }

  async function keepAsNew() {
    setIsKeeping(true);
    saver.keepAsNew();
    const isSaved = await saver.flush();
    setIsKeeping(false);
    if (isSaved) router.replace(`/essays/${saver.id}`);
  }

  function remove() {
    setProblem(undefined);
    // It opens the list once the essay is gone.
    startDeleting(async () => {
      const result = await deleteEssayAction(essay.id).catch((cause: unknown) => {
        if (cause instanceof TypeError) {
          return { error: "Could not delete the essay. Check your connection and try again." };
        }
        throw cause;
      });
      setProblem(result?.error);
    });
  }

  const saveBar = (action: React.ReactNode) => (
    <SaveBar
      saving={saving}
      what="essay"
      onKeep={() => void keepAsNew()}
      onDrop={onNewest}
      isBusy={isLoading || isKeeping}
    >
      {action}
    </SaveBar>
  );

  return (
    <>
      <PageBand compact>
        <div className="flex flex-col gap-2.5">
          <Link
            href="/essays"
            className="flex items-center gap-1 self-start py-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeftIcon aria-hidden className="size-4" />
            Essays
          </Link>
          <div className="flex items-start justify-between gap-2">
            <h1 className="line-clamp-4 text-xl font-semibold wrap-anywhere sm:text-2xl">
              {text.question}
            </h1>
            <Button
              variant="ghost"
              size="lg"
              className="-mt-1.5 w-11 shrink-0 px-0"
              aria-label="Change the task"
              onClick={() => setIsChangingTask(true)}
            >
              <PencilIcon aria-hidden />
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">{findKind(text.kind)?.label}</p>
        </div>
      </PageBand>
      <div className="mx-auto flex w-[calc(100%-2rem)] max-w-3xl flex-col gap-4 pt-4">
        <Tabs.Root value={step} onValueChange={(next: Step) => setStep(next)}>
          <Tabs.List
            aria-label="Steps"
            className="mb-4 grid grid-cols-3 gap-1 rounded-full bg-card p-1 shadow-soft"
          >
            {STEPS.map(({ id: value, label }) => (
              <Tabs.Tab
                key={value}
                value={value}
                className="h-11 cursor-pointer rounded-full text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-active:bg-brand-soft data-active:text-brand-text"
              >
                {label}
              </Tabs.Tab>
            ))}
          </Tabs.List>

          <Tabs.Panel ref={panel} value="plan" className={CARD}>
            <PlanStep
              questions={essay.planQuestions}
              answers={text.answers}
              order={essay.order}
              coaching={coaching}
              onAnswer={(index, answer) => {
                const answers = (essay.planQuestions ?? []).map(
                  (_, place) => text.answers[place] ?? "",
                );
                answers[index] = answer;
                change({ answers });
              }}
              onAsk={(action) => void ask(action)}
              onWrite={() => goTo("write")}
            />
            {essay.planQuestions &&
              saveBar(
                <Button
                  size="lg"
                  variant={essay.order ? "default" : "outline"}
                  onClick={() => goTo("write")}
                >
                  Write
                </Button>,
              )}
          </Tabs.Panel>

          <Tabs.Panel value="write" keepMounted className={`${CARD} data-hidden:hidden`}>
            {essay.order && (
              <details className="rounded-2xl border px-4">
                <summary className="flex min-h-11 cursor-pointer items-center font-medium">
                  My plan
                </summary>
                <div className="pb-4">
                  <PlanParts parts={essay.order} />
                </div>
              </details>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-draft`}>Your draft</Label>
              <Textarea
                ref={textarea}
                id={`${id}-draft`}
                value={text.draft}
                onChange={(event) => change({ draft: event.target.value })}
                maxLength={MAX_DRAFT_LENGTH}
                aria-describedby={`${id}-count`}
                placeholder="Write here in your own words. It does not have to be perfect."
                className="min-h-72 leading-relaxed"
              />
              <p id={`${id}-count`} className="text-sm text-muted-foreground">
                {words.toLocaleString("en")} {words === 1 ? "word" : "words"}
                {left <= NEARLY_FULL && `. Room for ${left.toLocaleString("en")} more letters.`}
              </p>
            </div>
            {saveBar(
              <Button size="lg" onClick={() => goTo("feedback")}>
                Feedback
              </Button>,
            )}
          </Tabs.Panel>

          <Tabs.Panel ref={panel} value="feedback" className={CARD}>
            <FeedbackStep
              reviewed={essay.reviewed}
              text={text}
              coaching={coaching}
              onAsk={() => void ask("feedback")}
              onShow={show}
              onWrite={() => goTo("write")}
            />
          </Tabs.Panel>
        </Tabs.Root>
        <p role="status" className="sr-only">
          {coaching.busy ? "Sage is working on it." : isReady ? "Sage is done." : ""}
        </p>

        <FormError>{problem}</FormError>
        <div className="flex flex-wrap gap-2">
          {text.draft.trim() && (
            <DownloadButton
              source={{ type: "essay", essayId: essay.id }}
              className="text-sm"
              before={() => saver.flush()}
            />
          )}
          <ConfirmDialog
            trigger={
              <Button variant="outline" size="lg" className="text-sm" disabled={isDeleting}>
                <Trash2Icon aria-hidden />
                {isDeleting ? "Deleting…" : "Delete"}
              </Button>
            }
            title="Delete this essay?"
            description="Your plan, your draft and the feedback will be gone for good. This does not give back questions used today."
          >
            <DialogClose render={<Button variant="destructive" size="lg" />} onClick={remove}>
              Delete for good
            </DialogClose>
          </ConfirmDialog>
        </div>
      </div>

      <Dialog open={isChangingTask} onOpenChange={setIsChangingTask}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Change the task</DialogTitle>
            <DialogDescription>Your plan and your draft stay.</DialogDescription>
          </DialogHeader>
          {/* Mounted only while open, so it always starts from the current task. */}
          <TaskForm
            start={text}
            label="Save"
            onSubmit={(task) => {
              change(task);
              setIsChangingTask(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
