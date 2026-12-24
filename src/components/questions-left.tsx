import { questionsToday } from "@/lib/answers";
import { PLANS } from "@/lib/plans";
import { getPlan } from "@/lib/subscriptions";

/**
 * How many questions the learner has left today, for screens without the sidebar, which shows
 * it too. Nothing on Pro, which is sold as unlimited.
 */
export async function QuestionsLeft({ userId }: { userId: string }) {
  const [{ plan }, used] = await Promise.all([getPlan(userId), questionsToday(userId)]);
  const { questionsPerDay, unlimited } = PLANS[plan];
  if (used === null || unlimited) return null;
  const left = Math.max(0, questionsPerDay - used);
  return (
    <p className="self-start rounded-full bg-card/85 px-3.5 py-1.5 text-sm">
      <span className="font-semibold">{left}</span> of {questionsPerDay} questions left today
    </p>
  );
}
