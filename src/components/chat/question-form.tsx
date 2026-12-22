"use client";

import { FileTextIcon, ImageIcon, PaperclipIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useId, useRef, useState } from "react";
import { FormError, Notice } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_QUESTION_LENGTH } from "@/lib/questions";
import { DEFAULT_FILE_QUESTION, UPLOAD_ACCEPT, UPLOAD_HELP } from "@/lib/upload-rules";
import { cn } from "@/lib/utils";
import { checkFile, fileType } from "./upload-file";

export type AskResult = {
  error?: string;
  /** Keep the text in the box. */
  keep?: boolean;
  /** The daily limit was reached, and a paid plan would give more. */
  upgrade?: boolean;
};

export function QuestionForm({
  onAsk,
  adjustButton,
  pinned = false,
  disabled = false,
  attach,
}: {
  onAsk: (question: string, file: File | null) => Promise<AskResult>;
  adjustButton: React.ReactNode;
  /** Keeps the form at the bottom of the screen. */
  pinned?: boolean;
  /** Stops new questions while an answer is being written. */
  disabled?: boolean;
  /** "allowed" for signed-in learners; "signup" shows guests how to get it. */
  attach?: "allowed" | "signup";
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string>();
  const [upgrade, setUpgrade] = useState(false);
  const [showSignup, setShowSignup] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  async function ask() {
    const question = text.trim() || (file ? DEFAULT_FILE_QUESTION : "");
    if (!question) return;
    const sending = file;
    try {
      const result = await onAsk(question, sending);
      setError(result.error);
      setUpgrade(Boolean(result.error && result.upgrade));
      if (!result.error && !result.keep) {
        // Keep anything typed or chosen while waiting.
        setText((current) => (current.trim() === text.trim() ? "" : current));
        setFile((current) => (current === sending ? null : current));
      }
    } catch (cause) {
      unstable_rethrow(cause);
      setUpgrade(false);
      setError("Could not send your question. Check your connection and try again.");
    }
  }

  function choose(chosen: File | undefined) {
    if (picker.current) picker.current.value = "";
    if (!chosen) return;
    const problem = checkFile(chosen);
    setError(problem ?? undefined);
    setUpgrade(false);
    if (!problem) setFile(chosen);
  }

  return (
    <form
      action={ask}
      className={`flex flex-col gap-3 ${pinned ? "sticky bottom-0 border-t bg-background py-3" : ""}`}
    >
      <Label htmlFor={id}>Your question</Label>
      <Textarea
        id={id}
        rows={2}
        maxLength={MAX_QUESTION_LENGTH}
        required={!file}
        placeholder={file ? DEFAULT_FILE_QUESTION : undefined}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="max-h-40"
      />
      {file && (
        <div className="flex items-center gap-2 self-start rounded-lg border px-3 py-1.5 text-sm">
          <AttachmentIcon type={fileType(file)} />
          <span className="max-w-56 truncate">{file.name}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${file.name}`}
            onClick={() => setFile(null)}
          >
            <XIcon aria-hidden />
          </Button>
        </div>
      )}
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
      <div className="flex gap-2">
        {adjustButton}
        {attach && (
          <>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="px-3"
              aria-label={`Attach a file. ${UPLOAD_HELP}`}
              title={UPLOAD_HELP}
              disabled={attach === "allowed" && disabled}
              onClick={() =>
                attach === "allowed" ? picker.current?.click() : setShowSignup((shown) => !shown)
              }
            >
              <PaperclipIcon aria-hidden />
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
        <SubmitButton className="flex-1" disabled={disabled || (!text.trim() && !file)}>
          Ask
        </SubmitButton>
      </div>
    </form>
  );
}

export function AttachmentIcon({ type }: { type: string }) {
  const Icon = type.startsWith("image/") || type === "image" ? ImageIcon : FileTextIcon;
  return <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />;
}
