import Link from "next/link";
import { LearnButton } from "@/app/exams/today-tasks";
import { TopicQuizButton } from "@/app/progress/topic-quiz-button";
import { WithoutCanvas } from "@/components/canvas/canvas-context";
import { AnswerText } from "@/components/chat/answer-text";
import { MarkIcon } from "@/components/chat/quiz-parts";
import { buttonVariants } from "@/components/ui/button";
import { mockMessage, type MockMark } from "@/lib/mock-exam";
import type { SavedMock } from "@/lib/mock-exams";
import { givenAnswer, markLabel, rightAnswer } from "@/lib/quiz";
import { cn } from "@/lib/utils";
import { OwnMark } from "./own-mark";

const CARD = "rounded-3xl bg-card p-5 shadow-soft";
const GOOD_SHARE = 0.8;

/** An exam that was handed in. */
export function MockResult({
  mock,
  title,
  quizzes,
}: {
  mock: SavedMock & { marks: MockMark[] };
  title: string;
  /** The quiz to take next on each topic, if it has one. */
  quizzes: { topicId: number; quizId: string | null }[];
}) {
  const { score, total } = mock.result!;
  const own = mock.ownMarks.length;
  const toPractise = mock.topics
    .filter((topic) => topic.total > 0 && topic.score < GOOD_SHARE * topic.total)
    .sort((a, b) => a.score / a.total - b.score / b.total);
  return (
    <WithoutCanvas>
      <section className={cn(CARD, "flex flex-col gap-3")}>
        <h2 className="font-medium wrap-anywhere">{title}</h2>
        <div className="flex flex-col items-center gap-1 rounded-2xl bg-brand-soft p-5 text-center">
          <p className="text-3xl font-semibold">
            {score} out of {total}
          </p>
          {total > 0 && <p>{mockMessage(score, total)}</p>}
          {own > 0 && (
            <p className="text-sm">
              You also marked {own} {own === 1 ? "answer" : "answers"} as right yourself.
            </p>
          )}
        </div>
        {total < mock.length && (
          <p className="text-sm">Answers that could not be marked are left out of the score.</p>
        )}
        {mock.marks.some(({ byAi }) => byAi) && (
          <p className="text-sm">
            AI marked your written answers, and <strong>AI marking can be wrong</strong>. If you
            disagree, you can say so below each one.
          </p>
        )}
      </section>

      <section className={CARD}>
        <h2 className="font-medium">Your topics</h2>
        <ul className="mt-1 divide-y">
          {mock.topics
            .toSorted((a, b) => a.name.localeCompare(b.name))
            .map((topic) => (
              <li key={topic.id} className="flex items-baseline justify-between gap-4 py-2.5">
                <span className="min-w-0 wrap-anywhere">{topic.name}</span>
                <span className="shrink-0 text-sm">
                  {topic.total > 0 ? `${topic.score} of ${topic.total}` : "Not marked"}
                </span>
              </li>
            ))}
        </ul>
        <Link href="/progress" className="inline-block py-2 text-sm underline underline-offset-4">
          See my progress
        </Link>
      </section>

      {toPractise.length > 0 && (
        <section className={CARD}>
          <h2 className="font-medium">Practise next</h2>
          <ul className="mt-1 divide-y">
            {toPractise.map((topic, place) => {
              const quizId = quizzes.find(({ topicId }) => topicId === topic.id)?.quizId;
              return (
                <li key={topic.id} className="flex flex-col gap-2 py-3">
                  <span className="wrap-anywhere">{topic.name}</span>
                  {quizId ? (
                    <TopicQuizButton
                      quizId={quizId}
                      topic={topic.name}
                      label="Take the quiz"
                      variant={place === 0 ? undefined : "outline"}
                    />
                  ) : (
                    <LearnButton topicId={topic.id} isNext={place === 0} />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className={CARD}>
        <h2 className="font-medium">Questions and answers</h2>
        <ol className="mt-3 flex flex-col gap-3">
          {mock.questions.map((question, index) => {
            const mark = mock.marks[index];
            const given = givenAnswer(question, mock.answers[index]);
            return (
              <li key={index} className="flex gap-3 rounded-2xl border p-3">
                <MarkIcon correct={mark.correct} />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <p className="text-sm text-muted-foreground">
                    Question {index + 1}
                    <span className="sr-only">. {markLabel(mark.correct)}</span>
                  </p>
                  <div className="font-medium">
                    <AnswerText>{question.question}</AnswerText>
                  </div>
                  {!(mark.correct && question.type === "choice") && (
                    <div>
                      <span className="text-sm text-muted-foreground">You answered</span>
                      <AnswerText>{given ?? "No answer"}</AnswerText>
                    </div>
                  )}
                  <div>
                    <span className="text-sm text-muted-foreground">Answer</span>
                    <AnswerText>{rightAnswer(question)}</AnswerText>
                  </div>
                  <AnswerText>{question.explanation}</AnswerText>
                  {mark.byAi && (
                    <div className="flex flex-col gap-2 rounded-xl bg-muted p-3">
                      <p className="text-sm font-medium">
                        {mark.correct ? "AI marked this as right" : "AI marked this as not right"}
                      </p>
                      <AnswerText>{mark.note}</AnswerText>
                      {!mark.correct && (
                        <OwnMark
                          mockId={mock.id}
                          index={index}
                          on={mock.ownMarks.includes(index)}
                        />
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
      <Link href="/exams/mock/new" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Take another mock exam
      </Link>
    </WithoutCanvas>
  );
}
