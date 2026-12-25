"use client";

import { useRouter } from "next/navigation";
import { QuizButton } from "@/components/chat/quiz-button";

/** Opens a quiz the learner already has, and brings the map up to date afterwards. */
export function TopicQuizButton({
  quizId,
  topic,
  label,
  variant,
}: {
  quizId: string;
  topic: string;
  label: string;
  variant?: "outline";
}) {
  const router = useRouter();
  return (
    <QuizButton
      key={quizId}
      source={{ quizId }}
      label={label}
      title={`Quiz: ${topic}`}
      variant={variant}
      onFinished={() => router.refresh()}
    />
  );
}
