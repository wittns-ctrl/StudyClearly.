import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnswerText } from "@/components/chat/answer-text";
import { requireUser } from "@/lib/account";
import { isUuid } from "@/lib/chats";
import { rightCounts, type ClassLearner } from "@/lib/class";
import { loadResults } from "@/lib/classes";
import { givenAnswer, markLabel, rightAnswer, type QuizQuestion } from "@/lib/quiz";
import { DetailPage, LoadingDetail } from "@/components/detail-page";
import { QuestionList } from "../../../question-list";
import { RemoveQuiz } from "./remove-quiz";

export const metadata: Metadata = { title: "Quiz results" };

type Props = PageProps<"/classes/[classId]/quiz/[quizId]">;
const SUMMARY =
  "flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/60";

export default function ResultsPage({ params }: Props) {
  return (
    <main className="flex w-full flex-1 flex-col pb-10">
      <Suspense fallback={<LoadingDetail />}>
        <Results params={params} />
      </Suspense>
    </main>
  );
}

async function Results({ params }: Pick<Props, "params">) {
  const user = await requireUser();
  const { quizId } = await params;
  const quiz = isUuid(quizId) ? await loadResults(user.id, quizId) : null;
  if (!quiz) notFound();
  const { questions, learners } = quiz;
  const finished = learners.filter(({ result }) => result).length;
  const counts = rightCounts(questions, learners);
  return (
    <DetailPage
      back={{ href: `/classes/${quiz.classId}`, label: quiz.class }}
      title={quiz.title}
      about={`${finished} of ${learners.length} finished`}
    >
      <section className="flex flex-col gap-2 rounded-3xl bg-card p-5 shadow-soft">
        <h2 className="text-lg font-semibold">Learners</h2>
        <p className="text-sm text-muted-foreground">
          Each learner’s first try. Tap a name to see the answers.
        </p>
        {learners.length === 0 && <p>Nobody has joined this class yet.</p>}
        <ul className="divide-y">
          {learners.map((learner) => (
            <Learner key={learner.id} learner={learner} questions={questions} />
          ))}
        </ul>
      </section>
      <details className="rounded-3xl bg-card px-5 shadow-soft">
        <summary className={`${SUMMARY} min-h-14 font-medium`}>Questions</summary>
        <div className="pt-1 pb-5">
          <QuestionList
            questions={questions}
            extra={
              finished > 0 ? (index) => `${counts[index]} of ${finished} had it right` : undefined
            }
          />
        </div>
      </details>
      <RemoveQuiz classId={quiz.classId} quizId={quiz.id} />
    </DetailPage>
  );
}

function Learner({
  learner: { name, result },
  questions,
}: {
  learner: ClassLearner;
  questions: QuizQuestion[];
}) {
  if (!result) {
    return (
      <li className="flex min-h-12 items-center justify-between gap-3 py-2">
        <span className="wrap-anywhere">{name}</span>
        <span className="shrink-0 text-sm text-muted-foreground">Not yet</span>
      </li>
    );
  }
  return (
    <li>
      <details>
        <summary className={SUMMARY}>
          <span className="wrap-anywhere">{name}</span>
          <span className="shrink-0 font-medium text-brand-text">
            {result.score} of {result.total}
          </span>
        </summary>
        <ol className="flex flex-col gap-3 pt-1 pb-4">
          {questions.map((question, index) => {
            const { answer, correct } = result.answers[index];
            // Words that the AI refused to mark may not be safe to show.
            const isHidden = correct === null && question.type === "short" && answer !== null;
            return (
              <li key={index} className="flex flex-col gap-1 rounded-2xl border p-3 text-sm">
                <div className="font-medium">
                  <AnswerText>{question.question}</AnswerText>
                </div>
                <p className="text-muted-foreground">{markLabel(correct)}</p>
                {isHidden ? (
                  <p>This answer could not be marked, so it is not shown.</p>
                ) : question.type === "choice" && answer !== null ? (
                  <AnswerText>{givenAnswer(question, answer) ?? ""}</AnswerText>
                ) : (
                  // Typed by the learner, so never as Markdown.
                  <p className="wrap-anywhere">{answer ?? "No answer"}</p>
                )}
                {correct === false && (
                  <div className="text-muted-foreground">
                    <span>Right answer:</span>
                    <AnswerText>{rightAnswer(question)}</AnswerText>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </details>
    </li>
  );
}
