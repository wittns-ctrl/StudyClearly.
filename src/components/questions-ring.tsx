import { questionsToday } from "@/lib/answers";
import { PLANS } from "@/lib/plans";
import { getPlan } from "@/lib/subscriptions";

const RADIUS = 42;
const LENGTH = 2 * Math.PI * RADIUS;

/** How many questions the learner has left today. Nothing on Pro, which is sold as unlimited. */
export async function QuestionsRing({ userId }: { userId: string }) {
  const [{ plan }, used] = await Promise.all([getPlan(userId), questionsToday(userId)]);
  const { questionsPerDay, unlimited } = PLANS[plan];
  if (used === null || unlimited) return null;
  const left = Math.max(0, questionsPerDay - used);
  return (
    <div className="relative grid size-24 shrink-0 place-items-center rounded-full bg-card/85">
      <svg aria-hidden viewBox="0 0 96 96" className="absolute inset-0 -rotate-90">
        <circle cx="48" cy="48" r={RADIUS} fill="none" strokeWidth="7" className="stroke-muted" />
        {left > 0 && (
          <circle
            cx="48"
            cy="48"
            r={RADIUS}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={`${(left / questionsPerDay) * LENGTH} ${LENGTH}`}
            className="stroke-brand"
          />
        )}
      </svg>
      <p className="flex flex-col items-center text-center leading-tight">
        <span className="text-2xl font-semibold">{left}</span>
        <span className="text-xs text-muted-foreground">
          <span className="sr-only">{left === 1 ? "question " : "questions "}</span>left today
        </span>
      </p>
    </div>
  );
}
