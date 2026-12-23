import { CheckIcon } from "lucide-react";
import { PLANS, QUICK_FIXES_PER_DAY, type PlanId } from "@/lib/plans";

export function PlanPrice({ plan }: { plan: PlanId }) {
  return (
    <p>
      <span className="text-4xl font-semibold tracking-tight">${PLANS[plan].priceUsd}</span>
      <span className="text-muted-foreground"> / month</span>
    </p>
  );
}

export function PlanFeatures({ plan }: { plan: PlanId }) {
  const { questionsPerDay, unlimited } = PLANS[plan];
  const features = [
    unlimited ? "Unlimited questions" : `${questionsPerDay} questions a day`,
    `${QUICK_FIXES_PER_DAY} quick fixes and error explanations a day`,
    "All subjects, the code canvas and saved chats",
  ];
  return (
    <div className="flex flex-1 flex-col gap-3 text-sm">
      <ul className="flex flex-col gap-2">
        {features.map((feature) => (
          <li key={feature} className="flex gap-2">
            <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
            {feature}
          </li>
        ))}
      </ul>
      {unlimited && (
        <p className="text-muted-foreground">Fair use: up to {questionsPerDay} questions a day</p>
      )}
    </div>
  );
}
