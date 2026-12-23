"use client";

import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState } from "react";
import { AdjustButton } from "@/components/chat/adjust-button";
import { ChatStart, SubjectPicker } from "@/components/chat/chat-start";
import { PendingQuestion } from "@/components/chat/message-list";
import { QuestionForm, type AskResult, type QuestionBox } from "@/components/chat/question-form";
import { uploadFile } from "@/components/chat/upload-file";
import { PageBand } from "@/components/page-band";
import type { CategoryId } from "@/lib/categories";
import type { Preferences } from "@/lib/preferences";
import { startChat } from "./actions";

/** The start of a saved chat, for signed-in users. */
export function NewChat({
  accountPreferences,
  hero,
}: {
  accountPreferences: Preferences;
  hero: React.ReactNode;
}) {
  const router = useRouter();
  const box = useRef<QuestionBox>(null);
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
    <ChatStart
      started={pending !== null}
      hero={hero}
      band={
        <PageBand className="pt-6 pb-6 sm:pt-6 sm:pb-6">
          <h1 className="text-xl font-semibold">New chat</h1>
        </PageBand>
      }
      messages={
        <div className="flex flex-1 flex-col gap-5">
          <PendingQuestion question={pending ?? ""} />
        </div>
      }
      form={
        <QuestionForm
          ref={box}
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
      }
    >
      <SubjectPicker
        value={category}
        onChange={setCategory}
        onExample={(question) => box.current?.fill(question)}
      />
    </ChatStart>
  );
}
