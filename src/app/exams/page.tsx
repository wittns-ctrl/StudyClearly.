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

export const metadata: Metadata = { title: "Exams" };

export default function ExamsPage() {
  return (
    <BandPage title="Exams">
      <Suspense fallback={<LoadingCard />}>
        <Plans />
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
