import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LocalDate } from "@/components/local-date";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { isUuid } from "@/lib/chats";
import { loadClass } from "@/lib/classes";
import { listOwnQuizzes, readOwn } from "@/lib/groups";
import { DetailPage, LoadingDetail } from "@/components/detail-page";
import { QuestionList } from "../../question-list";
import { GiveQuiz } from "./give-quiz";

export const metadata: Metadata = { title: "Give a quiz" };

const CARD = "flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft";
type Props = PageProps<"/classes/[classId]/give">;

export default function GivePage({ params, searchParams }: Props) {
  return (
    <main className="flex w-full flex-1 flex-col pb-10">
      <Suspense fallback={<LoadingDetail />}>
        <Give params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Give({ params, searchParams }: Props) {
  const user = await requireUser();
  const [{ classId }, { quiz: quizId }] = await Promise.all([params, searchParams]);
  const found = isUuid(classId) ? await loadClass(user.id, classId) : null;
  if (found?.role !== "teacher") notFound();
  if (quizId !== undefined) {
    const id = String(quizId);
    const own = isUuid(id) ? await readOwn("quiz", id) : null;
    if (own?.item.kind !== "quiz") notFound();
    return (
      <DetailPage
        back={{ href: `/classes/${classId}/give`, label: "Choose another quiz" }}
        title={own.title}
        about="Read the questions before you give them. An AI wrote them, and it can make mistakes."
      >
        <section aria-label="Questions" className={CARD}>
          <QuestionList questions={own.item.content.questions} />
        </section>
        <GiveQuiz key={id} classId={classId} quizId={id} name={found.name} />
      </DetailPage>
    );
  }
  const quizzes = await listOwnQuizzes();
  return (
    <DetailPage back={{ href: `/classes/${classId}`, label: found.name }} title="Give a quiz">
      <section className={CARD}>
        <h2 className="font-medium">Your quizzes</h2>
        {quizzes.length > 0 && (
          <ul className="divide-y">
            {quizzes.map(({ id, title, createdAt }) => (
              <li key={id}>
                <Link
                  href={`/classes/${classId}/give?quiz=${id}`}
                  className="flex min-h-14 flex-col justify-center gap-0.5 rounded-xl py-2.5 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
                >
                  <span className="font-medium wrap-anywhere">{title}</span>
                  <span className="text-sm text-muted-foreground">
                    <LocalDate iso={createdAt} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col items-start gap-3 rounded-2xl bg-brand-soft p-4 text-sm">
          <p>
            {quizzes.length === 0 && "You have no quizzes yet. "}To make a new one, ask Sage to
            explain the topic, or add a file with your lesson. Then tap “Quiz me”. A new quiz counts
            as one of your questions.
          </p>
          <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Make a new quiz
          </Link>
        </div>
      </section>
    </DetailPage>
  );
}
