"use client";

import {
  ArrowUpIcon,
  FileTextIcon,
  ImageIcon,
  LoaderCircleIcon,
  MicIcon,
  PaperclipIcon,
  ScrollTextIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { useFormStatus } from "react-dom";
import { FormError, Notice } from "@/components/form-message";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CategoryId } from "@/lib/categories";
import { MAX_TITLE_LENGTH } from "@/lib/chat-limits";
import { MAX_QUESTION_LENGTH } from "@/lib/questions";
import {
  DEFAULT_FILE_QUESTION,
  SUMMARY_QUESTION,
  UPLOAD_ACCEPT,
  UPLOAD_HELP,
} from "@/lib/upload-rules";
import { cn } from "@/lib/utils";
import { CardsButton } from "./cards-button";
import { QuizButton } from "./quiz-button";
import { RecordingBar } from "./recording-bar";
import { checkFile, fileType } from "./upload-file";
import { useRecorder } from "./use-recorder";

export type AskResult = {
  error?: string;
  /** Keep the text in the box. */
  keep?: boolean;
  /** The daily limit was reached, and a paid plan would give more. */
  upgrade?: boolean;
};

/** Lets the page put a question in the box, or open the file picker. */
export type QuestionBox = { fill: (question: string) => void; attach: () => void };

export function QuestionForm({
  ref,
  onAsk,
  adjustButton,
  pinned = false,
  disabled = false,
  attach,
  category = "general",
  onStudied,
  placeholder = "Ask any study question…",
}: {
  ref?: Ref<QuestionBox>;
  onAsk: (question: string, file: File | null) => Promise<AskResult>;
  adjustButton: React.ReactNode;
  /** Keeps the form at the bottom of the screen. */
  pinned?: boolean;
  /** Stops new questions while an answer is being written. */
  disabled?: boolean;
  /** "allowed" for signed-in learners, who can also speak; "signup" shows guests how to get it. */
  attach?: "allowed" | "signup";
  /** The subject that quizzes and flashcards from a file go under. */
  category?: CategoryId;
  /** Called when a quiz or flashcards were made from a file. */
  onStudied?: () => void;
  placeholder?: string;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string>();
  const [upgrade, setUpgrade] = useState(false);
  const [showSignup, setShowSignup] = useState(false);
  const sending = useRef(false);
  /** Set by the Summary button, which asks this instead of what is in the box. */
  const askInstead = useRef<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const recorder = useRecorder({
    // Added to what is there, to be read and corrected before it is asked.
    onText(spoken) {
      setText((current) => `${current.trimEnd()} ${spoken}`.trim().slice(0, MAX_QUESTION_LENGTH));
      box.current?.focus();
    },
    onProblem(problem) {
      setError(problem);
      setUpgrade(false);
    },
  });

  useImperativeHandle(ref, () => ({
    fill(question) {
      setText(question);
      box.current?.focus();
    },
    attach: () => picker.current?.click(),
  }));

  async function ask() {
    const question = askInstead.current ?? (text.trim() || (file ? DEFAULT_FILE_QUESTION : ""));
    askInstead.current = null;
    if (!question) return;
    const sent = file;
    sending.current = true;
    try {
      const result = await onAsk(question, sent);
      setError(result.error);
      setUpgrade(Boolean(result.error && result.upgrade));
      if (!result.error && !result.keep) {
        // Keep anything typed or chosen while waiting.
        setText((current) => (current.trim() === text.trim() ? "" : current));
        setFile((current) => (current === sent ? null : current));
      }
    } catch (cause) {
      unstable_rethrow(cause);
      setUpgrade(false);
      setError("Could not send your question. Check your connection and try again.");
    } finally {
      sending.current = false;
    }
  }

  /** Enter sends where there is a mouse, so most likely a keyboard. On phones it adds a line. */
  function sendOnEnter(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    // Ctrl or Cmd + Enter sends everywhere, such as on a tablet with a keyboard.
    if (!hasMouse() && !event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    if (!event.repeat) send();
  }

  function send() {
    if (disabled || sending.current) return;
    if (text.trim() || file) box.current?.form?.requestSubmit();
    else box.current?.focus();
  }

  // Enter also sends when the cursor is in nothing else that uses it: after a click on the
  // page, or on a subject, which is outside this form.
  const sendFromPage = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.repeat || event.defaultPrevented) return;
    const from = event.target as Element;
    if (from !== document.body && !from.matches("input[type=radio]")) return;
    if (from.closest("form, [role=dialog]") || document.querySelector("[role=dialog]")) return;
    event.preventDefault();
    send();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => sendFromPage(event);
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, []);

  function choose(chosen: File | undefined) {
    if (picker.current) picker.current.value = "";
    if (!chosen) return;
    const problem = checkFile(chosen);
    setError(problem ?? undefined);
    setUpgrade(false);
    if (problem) return;
    setFile(chosen);
    // Ready for a question or Enter. On phones this would open the keyboard over the page.
    if (hasMouse()) box.current?.focus();
  }

  return (
    <form action={ask} className={cn("flex flex-col gap-2", pinned && "sticky bottom-0 pt-6 pb-2")}>
      {pinned && (
        // Hides the chat behind the box, fading out at the top and sides.
        <span
          aria-hidden
          className="absolute -inset-x-4 inset-y-0 -z-10 bg-linear-to-t from-background from-70% to-transparent xl:-inset-x-10 xl:mask-x-from-96%"
        />
      )}
      <div className="flex flex-col gap-2 rounded-3xl border border-input bg-card p-3 shadow-soft transition-colors focus-within:border-brand">
        <Label htmlFor={id} className="sr-only">
          Your question
        </Label>
        <div className="flex gap-2 px-1 pt-1">
          <SparklesIcon aria-hidden className="mt-1 size-4.5 shrink-0 text-brand" />
          <Textarea
            ref={box}
            id={id}
            rows={2}
            maxLength={MAX_QUESTION_LENGTH}
            required={!file}
            placeholder={file ? DEFAULT_FILE_QUESTION : placeholder}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={sendOnEnter}
            // The box around it shows the focus.
            className="max-h-40 min-h-13 resize-none rounded-none border-0 p-0 focus-visible:ring-0"
          />
        </div>
        {file && (
          <div className="flex items-center gap-2 self-start rounded-full bg-muted pl-3 text-sm">
            <AttachmentIcon type={fileType(file)} />
            <span className="max-w-48 truncate">{file.name}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              className="size-11"
              aria-label={`Remove ${file.name}`}
              onClick={() => setFile(null)}
            >
              <XIcon aria-hidden />
            </Button>
          </div>
        )}
        {file && (
          <FileChoices
            key={`${file.name} ${file.lastModified} ${file.size}`}
            file={file}
            category={category}
            disabled={disabled}
            onStudied={onStudied}
            onSummary={() => {
              if (sending.current) return;
              askInstead.current = `${SUMMARY_QUESTION} ${file.name}`.slice(0, MAX_TITLE_LENGTH);
              box.current?.form?.requestSubmit();
            }}
          />
        )}
        {recorder.state !== "off" && (
          <RecordingBar
            state={recorder.state}
            seconds={recorder.seconds}
            onStop={recorder.stop}
            onCancel={() => {
              recorder.cancel();
              box.current?.focus();
            }}
          />
        )}
        <div className={recorder.state === "off" ? "flex items-center gap-2" : "hidden"}>
          {attach && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="px-3.5 text-sm"
                aria-label={`Attach a file. ${UPLOAD_HELP}`}
                title={UPLOAD_HELP}
                disabled={attach === "allowed" && disabled}
                onClick={() =>
                  attach === "allowed" ? picker.current?.click() : setShowSignup((shown) => !shown)
                }
              >
                <PaperclipIcon aria-hidden />
                <span className="hidden sm:inline">Attach</span>
              </Button>
              {attach === "allowed" && (
                <input
                  ref={picker}
                  type="file"
                  accept={UPLOAD_ACCEPT}
                  hidden
                  onChange={(event) => choose(event.target.files?.[0])}
                />
              )}
            </>
          )}
          {attach === "allowed" && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="px-3.5 text-sm"
              aria-label="Speak your question"
              title="Speak your question"
              onClick={() => void recorder.start()}
            >
              <MicIcon aria-hidden />
              <span className="hidden sm:inline">Speak</span>
            </Button>
          )}
          {adjustButton}
          <AskButton disabled={disabled || (!text.trim() && !file)} />
        </div>
      </div>
      <FormError>{error}</FormError>
      {upgrade && (
        <Link
          href="/plans"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "self-start")}
        >
          See plans
        </Link>
      )}
      {showSignup && (
        <Notice>
          <Link href="/signup" className="underline">
            Sign up free
          </Link>{" "}
          to ask about a photo, PDF or Word file.
        </Notice>
      )}
      <p className="text-center text-xs text-muted-foreground">
        Sage can make mistakes. Check important facts.
        <span className="hidden pointer-fine:md:inline">
          {" "}
          Enter sends, Shift + Enter adds a line.
        </span>
      </p>
    </form>
  );
}

/** What Sage can make from a file, besides answering a question about it. */
function FileChoices({
  file,
  category,
  disabled,
  onStudied,
  onSummary,
}: {
  file: File;
  category: CategoryId;
  disabled: boolean;
  onStudied?: () => void;
  onSummary: () => void;
}) {
  const id = useId();
  const { pending } = useFormStatus();
  const isOff = disabled || pending;
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2 px-1">
      <p id={id} className="text-sm text-muted-foreground">
        Type a question about it, or choose:
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="text-sm"
          disabled={isOff}
          onClick={onSummary}
        >
          <ScrollTextIcon aria-hidden />
          Summary
        </Button>
        <QuizButton
          source={{ file, category }}
          label="Quiz me"
          title="Quiz me on this file"
          variant="outline"
          disabled={isOff}
          onCounted={onStudied}
        />
        <CardsButton
          source={{ file, category }}
          label="Flashcards"
          className=""
          disabled={isOff}
          onMade={() => onStudied?.()}
        />
      </div>
    </div>
  );
}

const hasMouse = () => window.matchMedia("(any-pointer: fine)").matches;

function AskButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="ml-auto pr-3" disabled={pending || disabled}>
      Ask
      {pending ? (
        <LoaderCircleIcon aria-label="Sending" className="animate-spin" />
      ) : (
        <ArrowUpIcon aria-hidden />
      )}
    </Button>
  );
}

export function AttachmentIcon({ type }: { type: string }) {
  const Icon = type.startsWith("image/") || type === "image" ? ImageIcon : FileTextIcon;
  return <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />;
}
