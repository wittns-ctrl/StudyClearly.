import { CheckIcon } from "lucide-react";
import { pictureCount, PLANS, QUICK_FIXES_PER_DAY, type PlanId } from "@/lib/plans";

export function PlanPrice({ plan }: { plan: PlanId }) {
  return (
    <p>
      <span className="text-4xl font-semibold tracking-tight">${PLANS[plan].priceUsd}</span>
      <span className="text-muted-foreground"> / month</span>
    </p>
  );
}

export function PlanFeatures({ plan }: { plan: PlanId }) {
  const { questionsPerDay, picturesPerDay, unlimited } = PLANS[plan];
  const features = [
    unlimited ? "Unlimited questions" : `${questionsPerDay} questions a day`,
    `${QUICK_FIXES_PER_DAY} quick fixes, hints and error explanations a day`,
    `${pictureCount(picturesPerDay)} a day`,
    "Quizzes, flashcards, exam plans, a progress map, the code canvas and saved chats",
  ];
  return (
    <ul className="flex flex-1 flex-col gap-2 text-sm">
      {features.map((feature) => (
        <li key={feature} className="flex gap-2">
          <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
          {feature}
        </li>
      ))}
    </ul>
  );
}
