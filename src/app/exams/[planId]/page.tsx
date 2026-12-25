import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DownloadButton } from "@/components/download/download-button";
import { LocalDate } from "@/components/local-date";
import { BandPage, LoadingCard } from "@/components/page-band";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/account";
import { findCategory } from "@/lib/categories";
import { daysLeftLabel, type PlanDay, type PlanTopic } from "@/lib/exam-plan";
import { openPlan } from "@/lib/exam-plans";
import { noon } from "@/lib/flashcards";
import { DeletePlanButton } from "../delete-plan-button";
import { TodayTasks } from "../today-tasks";

export const metadata: Metadata = { title: "Exam plan" };

const CARD = "rounded-3xl bg-card p-5 shadow-soft";
/** Later days still change with the learner's progress, so a week is enough. */
const DAYS_SHOWN = 6;

export default function PlanPage({ params }: PageProps<"/exams/[planId]">) {
  return (
    <BandPage
      title="Exam plan"
      aside={
        <Link href="/exams" className={buttonVariants({ variant: "outline", size: "lg" })}>
          All exams
        </Link>
      }
    >
      <Suspense fallback={<LoadingCard />}>
        <Plan params={params} />
      </Suspense>
    </BandPage>
  );
}

async function Plan({ params }: Pick<PageProps<"/exams/[planId]">, "params">) {
  const user = await requireUser();
  const open = await openPlan(user.id, (await params).planId);
  if (!open) notFound();
  const { plan, daysLeft, topics, tasks, upcoming, uncovered } = open;
  const strong = topics.filter(({ level }) => level === "strong").length;
  const names = new Map(topics.map(({ id, name }) => [id, name]));
  return (
    <>
      <section className={CARD}>
        <h2 className="text-lg font-semibold wrap-anywhere">{plan.name}</h2>
        <p className="text-muted-foreground">
          {findCategory(plan.category)?.label ?? "General"} · <LocalDate iso={noon(plan.examOn)} />
        </p>
        <p className="mt-3 text-2xl font-semibold">{daysLeftLabel(daysLeft)}</p>
        <p className="text-sm">
          Strong topics: {strong} of {topics.length}.{" "}
          <Link href="/progress" className="inline-block py-1 underline underline-offset-4">
            See my progress
          </Link>
        </p>
      </section>

      {daysLeft > 0 && (
        <TodayTasks
          tasks={tasks.map((task) => {
            const topic = topics.find(({ id }) => id === task.topicId)!;
            return {
              ...task,
              topic: topic.name,
              cardsDue: topic.cardsDue,
              quizId: topic.quizId,
            };
          })}
        />
      )}
      {upcoming.length > 0 && <ComingUp days={upcoming.slice(0, DAYS_SHOWN)} names={names} />}
      {daysLeft > 0 && uncovered.length > 0 && <TooMuch topics={uncovered} planId={plan.id} />}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {daysLeft > 0 && (
          <Link
            href={`/exams/mock/new?plan=${plan.id}`}
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Take a mock exam
          </Link>
        )}
        {daysLeft > 0 && (
          <DownloadButton source={{ type: "plan", planId: plan.id }} label="Download this plan" />
        )}
        {daysLeft >= 0 && (
          <Link
            href={`/exams/${plan.id}/edit`}
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Change the plan
          </Link>
        )}
        <DeletePlanButton planId={plan.id} name={plan.name} />
      </div>
    </>
  );
}

function ComingUp({ days, names }: { days: PlanDay[]; names: Map<number, string> }) {
  return (
    <section className={CARD}>
      <h2 className="font-medium">Coming up</h2>
      <p className="text-sm text-muted-foreground">
        The plan adjusts each day to what you know, and to the days that are left.
      </p>
      <ol className="mt-2 divide-y">
        {days.map(({ day, steps }) => (
          <li key={day} className="flex gap-4 py-3 text-sm">
            <span className="w-16 shrink-0 font-medium">
              {new Date(day).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" })}{" "}
              {new Date(day).getUTCDate()}
            </span>
            <ul className="flex min-w-0 flex-1 flex-col gap-1">
              {steps.map(({ topicId, kind }) => (
                <li key={topicId} className="wrap-anywhere">
                  {kind === "learn" ? "Learn" : "Practise"}: {names.get(topicId)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

function TooMuch({ topics, planId }: { topics: PlanTopic[]; planId: string }) {
  return (
    <section className={CARD}>
      <h2 className="font-medium">A little more time would help</h2>
      <p className="mt-1 text-sm wrap-anywhere">
        These topics do not fit yet: {topics.map(({ name }) => name).join(", ")}. You could add time
        or study days, or leave out what matters least.
      </p>
      <Link
        href={`/exams/${planId}/edit`}
        className="mt-1 inline-block py-2 text-sm underline underline-offset-4"
      >
        Change my time or topics
      </Link>
    </section>
  );
}
