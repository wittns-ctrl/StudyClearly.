"use client";

import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState } from "react";
import { AdjustButton } from "@/components/chat/adjust-button";
import { CanvasProvider } from "@/components/canvas/canvas-context";
import { ChatStart } from "@/components/chat/chat-start";
import { PendingQuestion } from "@/components/chat/message-list";
import { QuestionForm, type AskResult, type QuestionBox } from "@/components/chat/question-form";
import { uploadFile } from "@/components/chat/upload-file";
import { PageBand } from "@/components/page-band";
import { startAnswer } from "@/lib/answer-stream";
import { findCategory, type CategoryId } from "@/lib/categories";
import { formatCodeError, type CodeError } from "@/lib/code-errors";
import type { ChatPreferences, Preferences } from "@/lib/preferences";
import { MAX_QUESTION_LENGTH } from "@/lib/questions";
import { startChat } from "./actions";
import { ExampleQuestions, StudyTools, SubjectRow } from "./home-panels";

/** The start of a saved chat, for signed-in users. */
export function NewChat({
  accountPreferences,
  hero,
  review,
  recent,
}: {
  accountPreferences: Preferences;
  hero: React.ReactNode;
  /** The next exam and the flashcards due today, if any. */
  review: React.ReactNode;
  /** The latest chats, for screens without the sidebar. */
  recent: React.ReactNode;
}) {
  const router = useRouter();
  const box = useRef<QuestionBox>(null);
  const [category, setCategory] = useState<CategoryId>("general");
  const [adjusted, setAdjusted] = useState<ChatPreferences | null>(null);
  const preferences = adjusted ?? { ...accountPreferences, hintsFirst: false };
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
    // The answer is on its way while the chat page opens.
    startAnswer(result.chatId);
    setSent(question);
    // This page stays mounted, so clear it for the next new chat.
    setCategory("general");
    setAdjusted(null);
    router.push(`/chat/${result.chatId}`);
    return {};
  }

  function suggest(question: string, subject = category) {
    setCategory(subject);
    box.current?.fill(question);
  }

  /** There is no chat yet to explain the error in, so it becomes the first question. */
  async function askAboutError(request: CodeError) {
    const checked = formatCodeError(request);
    if ("error" in checked) return checked;
    if (checked.content.length > MAX_QUESTION_LENGTH) {
      return { error: "This code is too long to ask about here. Shorten it and run it again." };
    }
    suggest(checked.content, "computer_science");
    return {};
  }

  return (
    <ChatStart
      started={pending !== null}
      hero={hero}
      band={
        <PageBand compact>
          <h1 className="text-xl font-semibold">New chat</h1>
        </PageBand>
      }
      messages={
        <div className="flex flex-1 flex-col gap-5">
          <PendingQuestion question={pending ?? ""} />
        </div>
      }
      form={
        <div id="question">
          <QuestionForm
            ref={box}
            attach="allowed"
            category={category}
            onStudied={() => router.refresh()}
            placeholder={
              category === "general" ? undefined : `Ask about ${findCategory(category)?.label}…`
            }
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
      }
    >
      {review}
      <SubjectRow value={category} onChange={setCategory} />
      <CanvasProvider onExplain={askAboutError}>
        <div className="grid gap-4 md:grid-cols-2">
          <ExampleQuestions category={category} onPick={suggest} />
          <StudyTools
            onAttach={() => box.current?.attach()}
            onDraw={() => suggest("Draw the graph of y = x² − 4 and explain it.", "mathematics")}
          />
        </div>
      </CanvasProvider>
      {recent}
    </ChatStart>
  );
}
