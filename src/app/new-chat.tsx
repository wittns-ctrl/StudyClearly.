"use client";

import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useState } from "react";
import { AdjustButton } from "@/components/chat/adjust-button";
import { CategoryField } from "@/components/chat/category-field";
import { PendingQuestion } from "@/components/chat/message-list";
import { QuestionForm, type AskResult } from "@/components/chat/question-form";
import { uploadFile } from "@/components/chat/upload-file";
import type { CategoryId } from "@/lib/categories";
import type { Preferences } from "@/lib/preferences";
import { startChat } from "./actions";

/** The start of a saved chat, for signed-in users. */
export function NewChat({ accountPreferences }: { accountPreferences: Preferences }) {
  const router = useRouter();
  const [category, setCategory] = useState<CategoryId>("general");
  const [adjusted, setAdjusted] = useState<Preferences | null>(null);
  const preferences = adjusted ?? accountPreferences;
  // Shown while the chat is created, then kept until the chat page opens.
  const [sent, setSent] = useState<string | null>(null);
  const [pending, showPending] = useOptimistic(sent);
  // This page stays mounted but hidden after opening the chat. Clear it then.
  useEffect(() => () => setSent(null), []);

  async function ask(question: string, file: File | null): Promise<AskResult> {
    showPending(question);
    const upload = file ? await uploadFile(file) : null;
    if (upload && "error" in upload) return upload;
    const result = await startChat({ question, category, preferences, uploadId: upload?.uploadId });
    if ("error" in result) return result;
    setSent(question);
    // This page stays mounted, so clear it for the next new chat.
    setCategory("general");
    setAdjusted(null);
    router.push(`/chat/${result.chatId}`);
    return {};
  }

  return (
    <div className="flex flex-col gap-6">
      <CategoryField value={category} onChange={setCategory} />
      {pending && (
        <div className="flex flex-col gap-5">
          <PendingQuestion question={pending} />
        </div>
      )}
      <QuestionForm
        attach="allowed"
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
