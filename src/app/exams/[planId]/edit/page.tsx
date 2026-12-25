import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { requireUser } from "@/lib/account";
import { getPlanToEdit, today } from "@/lib/exam-plans";
import { getTopics } from "@/lib/study-progress";
import { PlanForm } from "../../plan-form";

export const metadata: Metadata = { title: "Change the plan" };

export default function EditPlanPage({ params }: PageProps<"/exams/[planId]/edit">) {
  return (
    <BandPage title="Change the plan">
      <Suspense fallback={<LoadingCard />}>
        <EditPlan params={params} />
      </Suspense>
    </BandPage>
  );
}

async function EditPlan({ params }: Pick<PageProps<"/exams/[planId]/edit">, "params">) {
  const user = await requireUser();
  const [found, known] = await Promise.all([
    getPlanToEdit((await params).planId),
    getTopics(user.id),
  ]);
  if (!found) notFound();
  const { plan, topics } = found;
  const others = known.filter(
    ({ id, category }) => category === plan.category && !topics.some((topic) => topic.id === id),
  );
  return (
    <PlanForm
      // This page stays mounted when it is left, so a changed plan needs a new form.
      key={JSON.stringify(found)}
      today={today()}
      plan={plan}
      chosen={topics.map(({ id }) => id)}
      topics={[...topics, ...others].map(({ id, name }) => ({ id, name, category: plan.category }))}
    />
  );
}
