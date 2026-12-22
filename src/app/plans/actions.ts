"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/account";
import { changePlan, createCheckout, paymentsReady, setRenewal } from "@/lib/dodo";
import { syncSubscription } from "@/lib/payments";
import { isPaidPlan, PLANS } from "@/lib/plans";
import { SITE_URL } from "@/lib/site-url";
import { findSubscription, getPlan } from "@/lib/subscriptions";

export type PlanActionState = { error?: string; done?: boolean };

const NOT_READY = "Payments are not set up yet. Please try again later.";

/** Sends the learner to Dodo's payment page for a plan. */
export async function choosePlan(
  _state: PlanActionState,
  formData: FormData,
): Promise<PlanActionState> {
  const user = await requireUser();
  const plan = formData.get("plan");
  if (!isPaidPlan(plan)) return { error: "Choose one of the plans shown." };
  if (!paymentsReady()) return { error: NOT_READY };

  const current = await getPlan(user.id);
  if (current.plan === plan) {
    return { error: `You already have ${PLANS[plan].label}.` };
  }
  if (current.plan === "pro") {
    return {
      error:
        "You have Pro until the end of the month you paid for. Cancel its renewal, then choose Plus once it ends.",
    };
  }

  const returnUrl = `${SITE_URL}/plans/return?plan=${plan}`;
  let link: string | null;
  try {
    const saved = current.plan === "plus" ? await findSubscription(user.id) : null;
    if (saved?.status === "active") {
      const { subscriptionId } = saved;
      link = await changePlan({ subscriptionId, plan, returnUrl });
      if (!link) await syncSubscription(subscriptionId);
    } else {
      link = await createCheckout({
        plan,
        userId: user.id,
        email: user.email,
        returnUrl,
        cancelUrl: `${SITE_URL}/plans?payment=cancelled`,
      });
    }
  } catch (error) {
    console.error("Could not start a checkout:", error instanceof Error ? error.message : error);
    return { error: "Could not open the payment page. Please try again." };
  }
  redirect(link ?? "/plans?payment=success");
}

/** Stops monthly renewal. The plan stays until the end of the time paid for. */
export async function cancelRenewal(): Promise<PlanActionState> {
  return changeRenewal(false, "Could not cancel the renewal. Please try again.");
}

/** Turns monthly renewal back on, before the plan has ended. */
export async function resumeRenewal(): Promise<PlanActionState> {
  return changeRenewal(true, "Could not turn renewal back on. Please try again.");
}

async function changeRenewal(renews: boolean, failure: string): Promise<PlanActionState> {
  const user = await requireUser();
  if (!paymentsReady()) return { error: NOT_READY };
  try {
    const saved = await findSubscription(user.id);
    if (!saved) return { error: "You have no paid plan." };
    await setRenewal(saved.subscriptionId, renews);
    await syncSubscription(saved.subscriptionId);
  } catch (error) {
    console.error("Could not change renewal:", error instanceof Error ? error.message : error);
    return { error: failure };
  }
  refresh();
  return { done: true };
}
