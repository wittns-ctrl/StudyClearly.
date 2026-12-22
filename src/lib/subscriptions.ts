import "server-only";
import { randomUUID } from "node:crypto";
import { CURRENCY, type Transaction } from "@/lib/flutterwave";
import { PLANS, type PaidPlanId, type PlanId } from "@/lib/plans";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Learners' plans and payments. Learners can read their own; only the server writes, through
// the admin client, after verifying with Flutterwave. See 20261227090000_plans_and_payments.sql.

// Card renewals can arrive some hours after the month ends.
const RENEWAL_GRACE_MS = 24 * 60 * 60 * 1000;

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

/** Saves a checkout before sending the learner to pay. Returns its reference. */
export async function startPayment(userId: string, plan: PaidPlanId): Promise<string> {
  const txRef = `sage-${randomUUID()}`;
  const { error } = await createAdminClient().from("payments").insert({
    user_id: userId,
    plan,
    tx_ref: txRef,
    amount: PLANS[plan].priceUsd,
    currency: CURRENCY,
  });
  if (error) throw new Error("Could not save the checkout", { cause: error });
  return txRef;
}

/** A checkout we started, by its reference. */
export async function findPayment(txRef: string) {
  const { data, error } = await createAdminClient()
    .from("payments")
    .select("user_id, plan, amount, currency, status")
    .eq("tx_ref", txRef)
    .maybeSingle();
  if (error) throw new Error("Could not read the payment", { cause: error });
  return data as {
    user_id: string;
    plan: PaidPlanId;
    amount: number;
    currency: string;
    status: "pending" | "successful";
  } | null;
}

/** The account whose earlier card payment created this Flutterwave customer. */
export async function findUserByCustomer(customerId: number): Promise<string | null> {
  const { data, error } = await createAdminClient()
    .from("subscriptions")
    .select("user_id")
    .eq("flw_customer_id", customerId)
    .maybeSingle();
  if (error) throw new Error("Could not find the customer", { cause: error });
  return data?.user_id ?? null;
}

/** Records a payment verified with Flutterwave and extends the plan. Safe to repeat. */
export async function recordPayment(
  userId: string,
  plan: PaidPlanId,
  txRef: string,
  transaction: Transaction,
) {
  const { data, error } = await createAdminClient().rpc("record_payment", {
    p_user_id: userId,
    p_plan: plan,
    p_tx_ref: txRef,
    p_flw_transaction_id: transaction.id,
    p_amount: transaction.amount,
    p_currency: transaction.currency,
    p_flw_customer_id: transaction.customer?.id ?? null,
    p_upgrade_ratio: PLANS.plus.priceUsd / PLANS.pro.priceUsd,
  });
  if (error) throw new Error("Could not record the payment", { cause: error });
  return data as "ok" | "done";
}

export async function setAutoRenew(userId: string, autoRenew: boolean) {
  const { error } = await createAdminClient().rpc("set_auto_renew", {
    p_user_id: userId,
    p_auto_renew: autoRenew,
  });
  if (error) throw new Error("Could not change renewal", { cause: error });
}
