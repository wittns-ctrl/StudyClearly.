import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { findSize, mockTitle, withoutAnswer } from "@/lib/mock-exam";
import { getMock } from "@/lib/mock-exams";
import { getTopics } from "@/lib/study-progress";
import { MockExam } from "./mock-exam";
import { MockResult } from "./mock-result";

export const metadata: Metadata = { title: "Mock exam" };

export default function MockPage({ params }: PageProps<"/exams/mock/[mockId]">) {
  return (
    <BandPage
      title="Mock exam"
      aside={
        <Link href="/exams" className={buttonVariants({ variant: "outline", size: "lg" })}>
          All exams
        </Link>
      }
    >
      <Suspense fallback={<LoadingCard />}>
        <Mock params={params} />
      </Suspense>
    </BandPage>
  );
}

async function Mock({ params }: Pick<PageProps<"/exams/mock/[mockId]">, "params">) {
  const user = await requireUser();
  const mock = await getMock((await params).mockId);
  if (!mock) notFound();
  const title = mockTitle(mock.topics.map(({ name }) => name));
  if (mock.marks) {
    const topics = await getTopics(user.id);
    return (
      <MockResult
        mock={{ ...mock, marks: mock.marks }}
        title={title}
        quizzes={topics.map(({ id, quizId }) => ({ topicId: id, quizId }))}
      />
    );
  }
  const minutes = findSize(mock.length)!.minutes;
  return (
    <MockExam
      mockId={mock.id}
      title={title}
      minutes={minutes}
      // Without the answers: an exam gives no help.
      questions={mock.questions.map(withoutAnswer)}
      saved={mock.answers}
      begun={mock.begun}
      secondsLeft={mock.begunAt && mock.timed ? timeLeft(mock.begunAt, minutes) : null}
    />
  );
}

const timeLeft = (begunAt: string, minutes: number) =>
  Math.max(0, Math.round((Date.parse(begunAt) - Date.now()) / 1000) + minutes * 60);
