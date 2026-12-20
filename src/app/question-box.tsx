"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { FormError, Notice } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { askQuestion, type AskState } from "./actions";

export function QuestionBox() {
  const [question, setQuestion] = useState("");
  const [limitOpen, setLimitOpen] = useState(false);
  const [state, formAction] = useActionState(
    async (previous: AskState, formData: FormData): Promise<AskState> => {
      const next = await askQuestion(previous, formData);
      if (next.status === "limit") setLimitOpen(true);
      if (next.status === "answered") {
        // Keep anything typed while waiting for the reply.
        setQuestion((current) => (current.trim() === next.question ? "" : current));
      }
      return next;
    },
    { status: "idle" },
  );

  return (
    <div className="flex flex-col gap-4">
      <form action={formAction} className="flex flex-col gap-3">
        <Label htmlFor="question">Your question</Label>
        <Textarea
          id="question"
          name="question"
          rows={3}
          maxLength={2000}
          required
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        {state.status === "error" && <FormError>{state.message}</FormError>}
        <SubmitButton disabled={!question.trim()}>Ask</SubmitButton>
      </form>

      {state.status === "answered" && (
        <section aria-live="polite" className="flex flex-col gap-2 rounded-lg border p-4">
          <p className="font-medium wrap-anywhere">{state.question}</p>
          <p className="text-muted-foreground">
            Sage AI cannot answer yet. Real answers are coming soon.
          </p>
        </section>
      )}
      {state.status === "answered" && state.guestQuestionsLeft !== null && (
        <Notice>{guestMessage(state.guestQuestionsLeft)}</Notice>
      )}

      <Dialog open={limitOpen} onOpenChange={setLimitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>You have used your 3 guest questions</DialogTitle>
            <DialogDescription>
              Create a free account to keep asking, with 15 questions a day. Want unlimited
              questions? A Pro plan is coming soon.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Link
              href="/signup"
              onClick={() => setLimitOpen(false)}
              className={buttonVariants({ size: "lg" })}
            >
              Create a free account
            </Link>
            <Link
              href="/login"
              onClick={() => setLimitOpen(false)}
              className={buttonVariants({ variant: "ghost", size: "lg" })}
            >
              Log in
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function guestMessage(left: number) {
  if (left === 0) return "That was your last guest question. Sign up free to keep asking.";
  return `${left} guest ${left === 1 ? "question" : "questions"} left.`;
}
