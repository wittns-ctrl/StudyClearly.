import "server-only";
import { timingSafeEqual } from "node:crypto";
import { PLANS, type PaidPlanId } from "@/lib/plans";

// Flutterwave's v3 API, called only from the server with the secret key.
// Card details are entered on Flutterwave's own page and never reach us.

const API_URL = process.env.FLUTTERWAVE_API_URL ?? "https://api.flutterwave.com/v3";
const TIMEOUT_MS = 15_000;

/** Flutterwave's monthly payment plan for each of our plans (scripts/create-flutterwave-plans.mjs). */
const PLAN_IDS: Record<PaidPlanId, string | undefined> = {
  plus: process.env.FLUTTERWAVE_PLUS_PLAN_ID,
  pro: process.env.FLUTTERWAVE_PRO_PLAN_ID,
};

export const CURRENCY = "USD";

/** False until the keys and plan ids are in the environment. */
export function paymentsReady() {
  return Boolean(
    process.env.FLUTTERWAVE_SECRET_KEY &&
    process.env.FLUTTERWAVE_WEBHOOK_HASH &&
    PLAN_IDS.plus &&
    PLAN_IDS.pro,
  );
}

export class FlutterwaveError extends Error {
  /** The HTTP status from Flutterwave, or 0 if it could not be reached. */
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

async function request<T>(method: "GET" | "POST" | "PUT", path: string, body?: unknown) {
  const key = process.env.FLUTTERWAVE_SECRET_KEY;
  if (!key) throw new FlutterwaveError("FLUTTERWAVE_SECRET_KEY is not set");
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const json = (await response.json().catch(() => null)) as {
    status?: string;
    message?: string;
    data?: T;
  } | null;
  if (!response.ok || json?.status !== "success") {
    // Only Flutterwave's status and message are logged; never the key.
    throw new FlutterwaveError(
      `${method} ${path.split("?")[0]}: HTTP ${response.status} ${json?.message ?? ""}`,
      response.status,
    );
  }
  return json.data as T;
}

/** Starts a card checkout for a monthly plan. Returns the address of Flutterwave's payment page. */
export async function createCheckout(options: {
  plan: PaidPlanId;
  txRef: string;
  email: string;
  redirectUrl: string;
}) {
  const data = await request<{ link: string }>("POST", "/payments", {
    tx_ref: options.txRef,
    amount: PLANS[options.plan].priceUsd,
    currency: CURRENCY,
    redirect_url: options.redirectUrl,
    payment_options: "card",
    payment_plan: PLAN_IDS[options.plan],
    customer: { email: options.email },
    customizations: { title: `Sage AI ${PLANS[options.plan].label}` },
  });
  return data.link;
}

export type Transaction = {
  id: number;
  tx_ref: string;
  status: string;
  amount: number;
  currency: string;
  customer: { id: number; email: string };
  payment_plan?: number | string | null;
};

/** Asks Flutterwave about a transaction. Webhooks and return links are never trusted alone. */
export function verifyTransaction(id: number) {
  return request<Transaction>("GET", `/transactions/${id}/verify`);
}

/**
 * The paid plan a renewal was for: from its payment plan, or else from its price.
 * Null if it matches neither.
 */
export function planOf(transaction: Transaction): PaidPlanId | null {
  const planId = transaction.payment_plan == null ? null : String(transaction.payment_plan);
  const plans = ["plus", "pro"] as const;
  const byPlan = plans.find((plan) => planId !== null && planId === PLAN_IDS[plan]);
  if (byPlan) return byPlan;
  if (transaction.currency !== CURRENCY) return null;
  return plans.find((plan) => Number(transaction.amount) === PLANS[plan].priceUsd) ?? null;
}

type Subscription = { id: number; status: string; plan: number | string };

/** Stops a customer's renewals for the given plans. Returns how many were cancelled. */
export async function cancelSubscriptions(email: string, plans: PaidPlanId[] = ["plus", "pro"]) {
  let cancelled = 0;
  for (const plan of plans) {
    if (!PLAN_IDS[plan]) continue;
    const query = new URLSearchParams({ email, plan: PLAN_IDS[plan] });
    const subscriptions = await request<Subscription[]>("GET", `/subscriptions?${query}`);
    for (const subscription of subscriptions ?? []) {
      if (subscription.status !== "active") continue;
      await request("PUT", `/subscriptions/${subscription.id}/cancel`);
      cancelled += 1;
    }
  }
  return cancelled;
}

/** Checks the secret hash Flutterwave sends with each webhook (the verif-hash header). */
export function isGenuineWebhook(hash: string | null) {
  const expected = process.env.FLUTTERWAVE_WEBHOOK_HASH;
  if (!expected || !hash) return false;
  const a = Buffer.from(hash);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
