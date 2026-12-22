import "server-only";
import {
  endSubscription,
  getPayment,
  getSubscription,
  planOf,
  type DodoSubscription,
} from "@/lib/dodo";
import type { PaidPlanId } from "@/lib/plans";
import { findSubscription, savePayment, saveSubscription } from "@/lib/subscriptions";

// Copies what Dodo says into our database. Return links and webhooks only say what to look
// up; everything saved here is read from Dodo's API, so a repeated, late or forged call can
// never do more than refresh a plan to its true state.

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Over for good: no time left and no more charges. */
const ENDED: DodoSubscription["status"][] = ["cancelled", "failed", "expired"];

export type SyncResult = {
  status: DodoSubscription["status"];
  /** Null if the subscription is not for one of our plans. */
  plan: PaidPlanId | null;
};

function accountOf(metadata: { user_id?: unknown } | null) {
  const id = metadata?.user_id;
  return typeof id === "string" && UUID.test(id) ? id : null;
}

/** Brings an account's plan in line with a Dodo subscription. Safe to repeat. */
export async function syncSubscription(subscriptionId: string): Promise<SyncResult> {
  const subscription = await getSubscription(subscriptionId);
  const { status } = subscription;
  const plan = planOf(subscription);
  const userId = accountOf(subscription.metadata);
  if (!plan || !userId) {
    console.error("Subscription is not for one of our plans:", subscriptionId);
    return { status, plan: null };
  }

  const saved = await findSubscription(userId);
  let replaced: DodoSubscription | null = null;
  if (saved?.subscriptionId !== subscriptionId) {
    // Only a paid subscription may start a plan or take the place of another one.
    if (status !== "active") return { status, plan };
    const other = saved && (await getSubscription(saved.subscriptionId));
    if (other && !ENDED.includes(other.status)) {
      // Two at once, for example paid in two tabs: keep one, or the card pays for both.
      if (other.status === "active" && isBetter(other, subscription)) {
        console.error("Second subscription ended; its payment needs a refund:", subscriptionId);
        await endSubscription(subscriptionId);
        return { status, plan };
      }
      replaced = other;
    }
  }

  // Unpaid renewals (on_hold, past_due) add no time, whatever date Dodo gives.
  let paidUntil = saved?.paidUntil ?? subscription.next_billing_date;
  if (status === "active") paidUntil = subscription.next_billing_date;
  else if (ENDED.includes(status) && Date.parse(paidUntil) > Date.now()) {
    paidUntil = new Date().toISOString();
  }

  const isSaved = await saveSubscription(userId, {
    plan,
    paidUntil,
    autoRenew: status === "active" && !subscription.cancel_at_next_billing_date,
    status,
    subscriptionId,
  });
  if (!isSaved) {
    // The account was deleted while a payment was under way: never charge it again.
    if (!ENDED.includes(status)) await endSubscription(subscriptionId);
    console.error("Subscription ended because its account is gone:", subscriptionId);
    return { status, plan };
  }
  if (replaced) {
    await endSubscription(replaced.subscription_id);
    if (replaced.status === "active") {
      console.error("Earlier subscription ended; it may need a refund:", replaced.subscription_id);
    }
  }
  return { status, plan };
}

/** Whether to keep `a` when an account has two paid subscriptions: Pro first, then the newest. */
function isBetter(a: DodoSubscription, b: DodoSubscription) {
  const [planA, planB] = [planOf(a), planOf(b)];
  if (planA !== planB) return planA === "pro";
  return Date.parse(a.created_at) > Date.parse(b.created_at);
}

/** Keeps a record of a finished payment for the team. The plan itself comes from the subscription. */
export async function recordPayment(paymentId: string) {
  const payment = await getPayment(paymentId);
  const userId = accountOf(payment.metadata);
  if (payment.status !== "succeeded" || !userId) return;
  await savePayment(userId, payment);
}

/** Ends an account's subscription at once, so a deleted account is never charged. */
export async function endUserSubscription(userId: string) {
  const saved = await findSubscription(userId);
  if (!saved) return;
  const subscription = await getSubscription(saved.subscriptionId);
  if (!ENDED.includes(subscription.status)) await endSubscription(saved.subscriptionId);
}
