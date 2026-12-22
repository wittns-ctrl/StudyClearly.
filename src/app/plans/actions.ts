"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/account";
import { cancelSubscriptions, createCheckout, paymentsReady } from "@/lib/flutterwave";
import { isPaidPlan, PLANS } from "@/lib/plans";
import { SITE_URL } from "@/lib/site-url";
import { getPlan, setAutoRenew, startPayment } from "@/lib/subscriptions";

export type PlanActionState = { error?: string; done?: boolean };

const NOT_READY = "Payments are not set up yet. Please try again later.";

/** Sends the learner to Flutterwave's payment page for a plan. */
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

  let link: string;
  try {
    const txRef = await startPayment(user.id, plan);
    link = await createCheckout({
      plan,
      txRef,
      email: user.email,
      redirectUrl: `${SITE_URL}/plans/return`,
    });
  } catch (error) {
    console.error("Could not start a checkout:", error instanceof Error ? error.message : error);
    return { error: "Could not open the payment page. Please try again." };
  }
  redirect(link);
}

/** Stops monthly renewal. The plan stays until the end of the time paid for. */
export async function cancelRenewal(): Promise<PlanActionState> {
  const user = await requireUser();
  if (!paymentsReady()) return { error: NOT_READY };
  try {
    await cancelSubscriptions(user.email);
    await setAutoRenew(user.id, false);
  } catch (error) {
    console.error("Could not cancel renewal:", error instanceof Error ? error.message : error);
    return { error: "Could not cancel the renewal. Please try again." };
  }
  refresh();
  return { done: true };
}
