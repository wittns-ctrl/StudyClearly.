"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdjustButton } from "@/components/chat/adjust-button";
import { CategoryField } from "@/components/chat/category-field";
import { QuestionForm, type AskResult } from "@/components/chat/question-form";
import type { CategoryId } from "@/lib/categories";
import type { Preferences } from "@/lib/preferences";
import { startChat } from "./actions";

/** The start of a saved chat, for signed-in users. */
export function NewChat({ accountPreferences }: { accountPreferences: Preferences }) {
  const router = useRouter();
  const [category, setCategory] = useState<CategoryId>("general");
  const [adjusted, setAdjusted] = useState<Preferences | null>(null);
  const preferences = adjusted ?? accountPreferences;

  async function ask(question: string): Promise<AskResult> {
    const result = await startChat({ question, category, preferences });
    if ("error" in result) return result;
    // This page stays mounted, so clear it for the next new chat.
    setCategory("general");
    setAdjusted(null);
    router.push(`/chat/${result.chatId}`);
    return {};
  }

  return (
    <div className="flex flex-col gap-6">
      <CategoryField value={category} onChange={setCategory} />
      <QuestionForm
        onAsk={ask}
        adjustButton={
          <AdjustButton
            preferences={preferences}
            onSave={(next) => {
              setAdjusted(next);
              return {};
            }}
          />
        }
      />
    </div>
  );
}
