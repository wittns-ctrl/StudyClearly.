"use client";

import { useState } from "react";
import { AdjustButton } from "@/components/chat/adjust-button";
import { CategoryField } from "@/components/chat/category-field";
import { GuestLimitDialog } from "@/components/chat/guest-limit-dialog";
import { MessageList } from "@/components/chat/message-list";
import { QuestionForm, type AskResult } from "@/components/chat/question-form";
import { Notice } from "@/components/form-message";
import type { CategoryId } from "@/lib/categories";
import { askAsGuest } from "./actions";
import { useGuestPreferences } from "./use-guest-preferences";

/** A guest's chat. It lives only on this page and is never saved. */
export function GuestChat() {
  const [category, setCategory] = useState<CategoryId>("general");
  const [preferences, savePreferences] = useGuestPreferences();
  const [questions, setQuestions] = useState<string[]>([]);
  const [questionsLeft, setQuestionsLeft] = useState<number | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);

  async function ask(question: string): Promise<AskResult> {
    const result = await askAsGuest(question);
    if ("error" in result) return result;
    if ("limitReached" in result) {
      setLimitOpen(true);
      return { keep: true };
    }
    setQuestions((current) => [...current, question]);
    setQuestionsLeft(result.questionsLeft);
    return {};
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm">Try 3 questions without an account. Guest chats are not saved.</p>
      <CategoryField value={category} onChange={setCategory} />
      {questions.length > 0 && (
        <MessageList
          messages={questions.map((content, id) => ({ id, role: "user" as const, content }))}
        />
      )}
      {questionsLeft !== null && <Notice>{leftMessage(questionsLeft)}</Notice>}
      <QuestionForm
        onAsk={ask}
        adjustButton={
          <AdjustButton
            preferences={preferences}
            description="Your choices are remembered in this browser."
            onSave={(next) => {
              savePreferences(next);
              return {};
            }}
          />
        }
      />
      <GuestLimitDialog open={limitOpen} onOpenChange={setLimitOpen} />
    </div>
  );
}

function leftMessage(left: number) {
  if (left === 0) return "That was your last guest question. Sign up free to keep asking.";
  return `${left} guest ${left === 1 ? "question" : "questions"} left.`;
}
