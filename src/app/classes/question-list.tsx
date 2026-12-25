import { CheckIcon } from "lucide-react";
import { AnswerText } from "@/components/chat/answer-text";
import { rightAnswer, type QuizQuestion } from "@/lib/quiz";

/** All questions of a quiz with their right answers, for a teacher. */
export function QuestionList({
  questions,
  extra,
}: {
  questions: QuizQuestion[];
  /** Something to say about each question, such as how many had it right. */
  extra?: (index: number) => string;
}) {
  return (
    <ol className="flex flex-col divide-y">
      {questions.map((question, index) => (
        <li key={index} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
          <p className="text-sm text-muted-foreground">
            Question {index + 1}
            {extra && ` · ${extra(index)}`}
          </p>
          <div className="font-medium">
            <AnswerText>{question.question}</AnswerText>
          </div>
          {question.type === "choice" ? (
            <ul className="flex flex-col gap-1.5">
              {question.choices.map((choice, place) => {
                const isRight = place === question.answer;
                return (
                  <li key={place} className="flex gap-2">
                    <span className="mt-1 size-4 shrink-0 text-brand-text">
                      {isRight && <CheckIcon aria-hidden className="size-4" />}
                    </span>
                    {isRight && <span className="sr-only">Right answer:</span>}
                    <AnswerText>{choice}</AnswerText>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="flex gap-2">
              <CheckIcon aria-hidden className="mt-1 size-4 shrink-0 text-brand-text" />
              <span className="sr-only">Right answer:</span>
              <AnswerText>{rightAnswer(question)}</AnswerText>
            </div>
          )}
          <div className="text-sm text-muted-foreground">
            <AnswerText>{question.explanation}</AnswerText>
          </div>
        </li>
      ))}
    </ol>
  );
}
