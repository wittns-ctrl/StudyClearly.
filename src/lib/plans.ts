// Plans and their limits. Prices and limits can be changed here; plan ids are stored in the
// database, so never rename "plus" or "pro". Used in the browser and on the server.

export const PLANS = {
  free: { label: "Free", priceUsd: 0, questionsPerDay: 15, picturesPerDay: 1, unlimited: false },
  plus: { label: "Plus", priceUsd: 3, questionsPerDay: 50, picturesPerDay: 2, unlimited: false },
  /** Sold as unlimited; questionsPerDay is a hidden fair-use limit against misuse. */
  pro: { label: "Pro", priceUsd: 5, questionsPerDay: 100, picturesPerDay: 4, unlimited: true },
} as const;

export type PlanId = keyof typeof PLANS;
export type PaidPlanId = Exclude<PlanId, "free">;

export const PAID_PLANS: PaidPlanId[] = ["plus", "pro"];

/** Quick fixes and "Explain my error", per day, on every plan. */
export const QUICK_FIXES_PER_DAY = 60;

/** Marking short quiz answers and explaining mistakes, per day, on every plan. */
export const STUDY_TOOLS_PER_DAY = 60;

/** "1 AI picture", "2 AI pictures". */
export const pictureCount = (count: number) =>
  `${count} AI ${count === 1 ? "picture" : "pictures"}`;

export function isPaidPlan(value: unknown): value is PaidPlanId {
  return value === "plus" || value === "pro";
}

/** Shown when a signed-in learner has no questions left today. */
export function questionLimitMessage(plan: PlanId) {
  const reset = "You get new ones at midnight UTC.";
  if (plan === "pro") {
    return `You have reached today's fair-use limit of ${PLANS.pro.questionsPerDay} questions. ${reset}`;
  }
  return `You have used your ${PLANS[plan].questionsPerDay} questions for today. ${reset}`;
}
