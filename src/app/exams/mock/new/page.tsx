import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { getMockSources } from "@/lib/mock-exams";
import { cn } from "@/lib/utils";
import { MockForm } from "./mock-form";

export const metadata: Metadata = { title: "Mock exam" };

export default function NewMockPage({ searchParams }: PageProps<"/exams/mock/new">) {
  return (
    <BandPage title="Mock exam">
      <Suspense fallback={<LoadingCard />}>
        <NewMock searchParams={searchParams} />
      </Suspense>
    </BandPage>
  );
}

async function NewMock({ searchParams }: Pick<PageProps<"/exams/mock/new">, "searchParams">) {
  const user = await requireUser();
  const [{ plan }, { plans, subjects }] = await Promise.all([
    searchParams,
    getMockSources(user.id),
  ]);
  if (plans.length + subjects.length === 0) {
    return (
      <section className="flex flex-col items-start gap-3 rounded-3xl bg-card p-5 shadow-soft">
        <h2 className="text-lg font-semibold">First, some topics</h2>
        <p className="text-muted-foreground">
          A mock exam covers topics you have studied. Ask a question and take its quiz, or make an
          exam plan with your topics.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/" className={buttonVariants({ size: "lg" })}>
            Ask a question
          </Link>
          <Link
            href="/exams/new"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
          >
            Make a plan
          </Link>
        </div>
      </section>
    );
  }
  // Another plan's link must not show the choices made for this one.
  return <MockForm key={String(plan)} plans={plans} subjects={subjects} chosen={String(plan)} />;
}
