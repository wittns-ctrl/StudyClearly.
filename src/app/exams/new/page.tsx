import type { Metadata } from "next";
import { Suspense } from "react";
import { BandPage, LoadingCard } from "@/components/page-band";
import { requireUser } from "@/lib/account";
import { today } from "@/lib/exam-plans";
import { getTopics } from "@/lib/study-progress";
import { PlanForm } from "../plan-form";

export const metadata: Metadata = { title: "Plan an exam" };

export default function NewPlanPage() {
  return (
    <BandPage title="Plan an exam">
      <Suspense fallback={<LoadingCard />}>
        <NewPlan />
      </Suspense>
    </BandPage>
  );
}

async function NewPlan() {
  const user = await requireUser();
  const topics = await getTopics(user.id);
  return (
    <PlanForm
      today={today()}
      topics={topics.map(({ id, name, category }) => ({ id, name, category }))}
    />
  );
}
