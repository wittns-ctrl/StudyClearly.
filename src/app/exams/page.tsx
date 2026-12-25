import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CategoryTile } from "@/components/category-tile";
import { LocalDate } from "@/components/local-date";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { daysLeftLabel } from "@/lib/exam-plan";
import { listPlans } from "@/lib/exam-plans";
import { noon } from "@/lib/flashcards";
import { mockTitle } from "@/lib/mock-exam";
import { listMocks } from "@/lib/mock-exams";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Exams" };

export default function ExamsPage() {
  return (
    <BandPage title="Exams">
      <Suspense fallback={<LoadingCard />}>
        <Plans />
        <MockExams />
      </Suspense>
    </BandPage>
  );
}

async function Plans() {
  await requireUser();
  const plans = await listPlans();
  if (plans.length === 0) {
    return (
      <section className="flex flex-col items-start gap-3 rounded-3xl bg-card p-5 shadow-soft">
        <h2 className="text-lg font-semibold">Plan for your next exam</h2>
        <p className="text-muted-foreground">
          Say when it is, what it covers and how much time you have. You get a short list for each
          day, with the topics you find hardest first. It is free.
        </p>
        <Link href="/exams/new" className={buttonVariants({ size: "lg" })}>
          Make a plan
        </Link>
      </section>
    );
  }
  return (
    <>
      <ul className="divide-y rounded-3xl bg-card px-5 py-2 shadow-soft">
        {plans.map(({ id, name, category, examOn, daysLeft }) => (
          <li key={id}>
            <Link
              href={`/exams/${id}`}
              className="flex items-center gap-3 rounded-xl py-3 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
            >
              <CategoryTile category={category} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium wrap-anywhere">{name}</span>
                <span className="text-sm text-muted-foreground">
                  <LocalDate iso={noon(examOn)} /> · {daysLeftLabel(daysLeft)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/exams/new" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Plan another exam
      </Link>
    </>
  );
}

/** An exam that is not finished comes first, with the only link that matters then. */
async function MockExams() {
  await requireUser();
  const mocks = await listMocks();
  return (
    <section className="flex flex-col items-start gap-3 rounded-3xl bg-card p-5 shadow-soft">
      <h2 className="text-lg font-semibold">Mock exams</h2>
      <p className="text-muted-foreground">
        Try yourself out before the real one, with a clock if you like. You get a score, the answers
        and what to practise next.
      </p>
      {mocks.length > 0 && (
        <ul className="w-full divide-y">
          {mocks.map(({ id, category, length, topics, begun, result, on }) => (
            <li key={id}>
              <Link
                href={`/exams/mock/${id}`}
                className="flex items-center gap-3 rounded-xl py-3 outline-none hover:text-brand-text focus-visible:ring-3 focus-visible:ring-ring/60"
              >
                <CategoryTile category={category} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium wrap-anywhere">
                    {mockTitle(topics.map(({ name }) => name))}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {result
                      ? `${result.score} out of ${result.total}`
                      : begun
                        ? "Not handed in yet"
                        : `${length} questions, ready to start`}{" "}
                    · <LocalDate iso={on} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link
        href="/exams/mock/new"
        className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
      >
        Take a mock exam
      </Link>
    </section>
  );
}
