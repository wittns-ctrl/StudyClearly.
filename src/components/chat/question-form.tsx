"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useId, useState } from "react";
import { FormError } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_QUESTION_LENGTH } from "@/lib/questions";
import { cn } from "@/lib/utils";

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
}: {
  onAsk: (question: string) => Promise<AskResult>;
  adjustButton: React.ReactNode;
  /** Keeps the form at the bottom of the screen. */
  pinned?: boolean;
  /** Stops new questions while an answer is being written. */
  disabled?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [upgrade, setUpgrade] = useState(false);

  async function ask() {
    const question = text.trim();
    if (!question) return;
    try {
      const result = await onAsk(question);
      setError(result.error);
      setUpgrade(Boolean(result.error && result.upgrade));
      if (!result.error && !result.keep) {
        // Keep anything typed while waiting.
        setText((current) => (current.trim() === question ? "" : current));
      }
    } catch (cause) {
      unstable_rethrow(cause);
      setUpgrade(false);
      setError("Could not send your question. Check your connection and try again.");
    }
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
        required
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="max-h-40"
      />
      <FormError>{error}</FormError>
      {upgrade && (
        <Link
          href="/plans"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "self-start")}
        >
          See plans
        </Link>
      )}
      <div className="flex gap-2">
        {adjustButton}
        <SubmitButton className="flex-1" disabled={disabled || !text.trim()}>
          Ask
        </SubmitButton>
      </div>
    </form>
  );
}
