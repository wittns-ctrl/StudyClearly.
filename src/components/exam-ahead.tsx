import { CalendarCheckIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { daysLeftLabel } from "@/lib/exam-plan";
import { listPlans } from "@/lib/exam-plans";

/** The nearest exam, on the home page. Nothing without a plan. */
export async function ExamAhead() {
  const next = await listPlans().then(
    (plans) => plans.find(({ daysLeft }) => daysLeft >= 0),
    // Only an extra on this page.
    (error) => void console.error("Could not read the next exam:", error),
  );
  if (!next) return null;
  return (
    <section
      aria-label="Next exam"
      className="flex items-center gap-3 rounded-3xl bg-card p-3 pl-4 shadow-soft sm:pl-5"
    >
      <CalendarCheckIcon aria-hidden className="size-5 shrink-0 text-brand-text" />
      <p className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium wrap-anywhere">{next.name}</span>
        <span className="text-sm text-muted-foreground">{daysLeftLabel(next.daysLeft)}</span>
      </p>
      <Link href={`/exams/${next.id}`} className={buttonVariants({ size: "lg" })}>
        My plan
      </Link>
    </section>
  );
}
