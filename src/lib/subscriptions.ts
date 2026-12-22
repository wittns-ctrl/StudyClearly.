import "server-only";
import type { DodoPayment } from "@/lib/dodo";
import type { PaidPlanId, PlanId } from "@/lib/plans";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Learners' plans and payments. Learners can read their own; only the server writes, through
// the admin client, with what Dodo's API says. See 20261229090000_dodo_payments.sql.

// Card renewals can arrive some hours after the month ends.
const RENEWAL_GRACE_MS = 24 * 60 * 60 * 1000;
/** Postgres: the row points at an account that does not exist. */
const NO_ACCOUNT = "23503";

export type CurrentPlan = {
  plan: PlanId;
  /** For paid plans: when the time paid for ends. */
  paidUntil: string | null;
  autoRenew: boolean;
};

const FREE: CurrentPlan = { plan: "free", paidUntil: null, autoRenew: false };

/** The signed-in user's plan today. */
export async function getPlan(userId: string): Promise<CurrentPlan> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("plan, paid_until, auto_renew")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    // Falling back to Free only lowers the limit; it never gives anything away.
    console.error("Could not read the plan:", error.message);
    return FREE;
  }
  if (!data) return FREE;
  const ends = Date.parse(data.paid_until) + (data.auto_renew ? RENEWAL_GRACE_MS : 0);
  if (ends <= Date.now()) return FREE;
  return { plan: data.plan, paidUntil: data.paid_until, autoRenew: data.auto_renew };
}

export type SavedSubscription = {
  plan: PaidPlanId;
  paidUntil: string;
  autoRenew: boolean;
  /** Dodo's status, for the team's view. */
  status: string;
  /** Dodo's id. */
  subscriptionId: string;
};

/** An account's latest subscription, even if it has ended. */
export async function findSubscription(userId: string): Promise<SavedSubscription | null> {
  const { data, error } = await createAdminClient()
    .from("subscriptions")
    .select("plan, paid_until, auto_renew, status, dodo_subscription_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not read the subscription", { cause: error });
  if (!data) return null;
  return {
    plan: data.plan,
    paidUntil: data.paid_until,
    autoRenew: data.auto_renew,
    status: data.status,
    subscriptionId: data.dodo_subscription_id,
  };
}

/** Returns false if the account no longer exists. */
export async function saveSubscription(userId: string, subscription: SavedSubscription) {
  const { error } = await createAdminClient().from("subscriptions").upsert({
    user_id: userId,
    plan: subscription.plan,
    paid_until: subscription.paidUntil,
    auto_renew: subscription.autoRenew,
    status: subscription.status,
    dodo_subscription_id: subscription.subscriptionId,
    updated_at: new Date().toISOString(),
  });
  if (error?.code === NO_ACCOUNT) return false;
  if (error) throw new Error("Could not save the subscription", { cause: error });
  return true;
}

/** Saves a payment once, however often it is reported. */
export async function savePayment(userId: string, payment: DodoPayment) {
  const { error } = await createAdminClient()
    .from("payments")
    .upsert(
      {
        user_id: userId,
        dodo_payment_id: payment.payment_id,
        amount: payment.total_amount / 100,
        currency: payment.currency,
        paid_at: payment.created_at,
      },
      { onConflict: "dodo_payment_id", ignoreDuplicates: true },
    );
  if (error && error.code !== NO_ACCOUNT) {
    throw new Error("Could not save the payment", { cause: error });
  }
}
