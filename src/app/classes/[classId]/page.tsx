import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LocalDate } from "@/components/local-date";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { isUuid } from "@/lib/chats";
import { loadClass, type LearnerClass, type TeacherClass } from "@/lib/classes";
import { CHILD_HELPLINE } from "@/lib/groups";
import { SITE_URL } from "@/lib/site-url";
import { DetailPage, LoadingDetail } from "@/components/detail-page";
import { CloseClass, Invite, Learners, LeaveClass, QuizRow } from "./class-parts";

export const metadata: Metadata = { title: "Class" };

const CARD = "flex flex-col gap-3 rounded-3xl bg-card p-5 shadow-soft";

export default function OneClassPage({ params }: PageProps<"/classes/[classId]">) {
  return (
    <main className="flex w-full flex-1 flex-col pb-10">
      <Suspense fallback={<LoadingDetail />}>
        <OneClass params={params} />
      </Suspense>
    </main>
  );
}

async function OneClass({ params }: Pick<PageProps<"/classes/[classId]">, "params">) {
  const user = await requireUser();
  const { classId } = await params;
  const found = isUuid(classId) ? await loadClass(user.id, classId) : null;
  if (!found) notFound();
  return found.role === "teacher" ? <Teaching found={found} /> : <Learning found={found} />;
}

const BACK = { href: "/classes", label: "Classes" };

function Learning({ found }: { found: LearnerClass }) {
  return (
    <DetailPage
      back={BACK}
      title={found.name}
      about={`${found.teacher}, ${found.school}. You are ${found.myName} here.`}
    >
      <section className={CARD}>
        <h2 className="text-lg font-semibold">Quizzes</h2>
        {found.quizzes.length === 0 ? (
          <p className="text-muted-foreground">Your teacher has not given a quiz yet.</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Your teacher sees only your first try. After that, you can practise as often as you
              like.
            </p>
            <ul className="divide-y">
              {found.quizzes.map((quiz) => (
                <QuizRow key={quiz.id} quiz={quiz} helpline={CHILD_HELPLINE} />
              ))}
            </ul>
          </>
        )}
      </section>
      <LeaveClass classId={found.id} />
    </DetailPage>
  );
}

function Teaching({ found }: { found: TeacherClass }) {
  const { learners, quizzes } = found;
  const invite = (
    <Invite classId={found.id} code={found.code} until={found.codeUntil} siteUrl={SITE_URL} />
  );
  return (
    <DetailPage back={BACK} title={found.name} about="You teach this class.">
      {learners.length === 0 && invite}
      <section className={CARD}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Quizzes</h2>
          <Link href={`/classes/${found.id}/give`} className={buttonVariants({ size: "lg" })}>
            Give a quiz
          </Link>
        </div>
        {quizzes.length === 0 ? (
          <p className="text-muted-foreground">You have not given a quiz yet.</p>
        ) : (
          <ul className="divide-y">
            {quizzes.map(({ id, title, createdAt, finished }) => (
              <li key={id}>
                <Link
                  href={`/classes/${found.id}/quiz/${id}`}
                  className="flex flex-col gap-0.5 rounded-xl py-3 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
                >
                  <span className="font-medium wrap-anywhere">{title}</span>
                  <span className="text-sm text-muted-foreground">
                    {finished} of {learners.length} finished · <LocalDate iso={createdAt} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Learners learners={learners} />
      {learners.length > 0 && invite}
      <CloseClass classId={found.id} />
    </DetailPage>
  );
}
