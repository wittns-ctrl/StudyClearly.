import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaidPlanId } from "@/lib/plans";

// Dodo Payments' API, called only from the server with the secret key. Dodo is the legal
// seller: it takes the card on its own page, and collects and pays sales tax.

const TIMEOUT_MS = 15_000;
const MAX_WEBHOOK_AGE_S = 5 * 60;

/** Dodo's monthly product for each of our plans (scripts/create-dodo-products.mjs). */
const PRODUCT_IDS: Record<PaidPlanId, string | undefined> = {
  plus: process.env.DODO_PLUS_PRODUCT_ID,
  pro: process.env.DODO_PRO_PRODUCT_ID,
};

const isLive = () => Boolean(process.env.DODO_PAYMENTS_API_KEY?.startsWith("dodo_live_"));

function apiUrl() {
  // DODO_API_URL can point at a fake server for tests.
  if (process.env.DODO_API_URL) return process.env.DODO_API_URL;
  return isLive() ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
}

/**
 * False until the key and product ids are in the environment. Real payments also need the
 * webhook key, because renewals are only reported there.
 */
export function paymentsReady() {
  return Boolean(
    process.env.DODO_PAYMENTS_API_KEY &&
    PRODUCT_IDS.plus &&
    PRODUCT_IDS.pro &&
    (process.env.DODO_PAYMENTS_WEBHOOK_KEY || !isLive()),
  );
}

export class DodoError extends Error {
  /** The HTTP status from Dodo, or 0 if it could not be reached. */
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

async function request<T>(method: "GET" | "POST" | "PATCH", path: string, body?: unknown) {
  const key = process.env.DODO_PAYMENTS_API_KEY;
  if (!key) throw new DodoError("DODO_PAYMENTS_API_KEY is not set");
  let response: Response;
  try {
    response = await fetch(`${apiUrl()}${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    throw new DodoError(`${method} ${path}: ${error instanceof Error ? error.message : error}`);
  }
  const json = (await response.json().catch(() => null)) as (T & { message?: string }) | null;
  if (!response.ok) {
    // Only Dodo's status and message are logged; never the key.
    throw new DodoError(
      `${method} ${path}: HTTP ${response.status} ${json?.message ?? ""}`,
      response.status,
    );
  }
  return json as T;
}

export type DodoSubscription = {
  subscription_id: string;
  status:
    "pending" | "active" | "on_hold" | "paused" | "cancelled" | "failed" | "expired" | "past_due";
  product_id: string;
  created_at: string;
  /** The end of the time paid for. */
  next_billing_date: string;
  cancel_at_next_billing_date: boolean;
  /** Set by createCheckout, so it says which account paid. */
  metadata: { user_id?: unknown } | null;
};

export type DodoPayment = {
  payment_id: string;
  status: string | null;
  /** In the currency's smallest unit, such as cents, with tax. */
  total_amount: number;
  currency: string;
  created_at: string;
  metadata: { user_id?: unknown } | null;
};

export function getSubscription(id: string) {
  return request<DodoSubscription>("GET", `/subscriptions/${encodeURIComponent(id)}`);
}

export function getPayment(id: string) {
  return request<DodoPayment>("GET", `/payments/${encodeURIComponent(id)}`);
}

/** The plan a subscription pays for. Null if it is not one of our products. */
export function planOf(subscription: DodoSubscription): PaidPlanId | null {
  const plans = ["plus", "pro"] as const;
  return plans.find((plan) => PRODUCT_IDS[plan] === subscription.product_id) ?? null;
}

/** Starts a monthly plan. Returns the address of Dodo's payment page. */
export async function createCheckout(options: {
  plan: PaidPlanId;
  userId: string;
  email: string;
  returnUrl: string;
  cancelUrl: string;
}) {
  const session = await request<{ checkout_url: string | null }>("POST", "/checkouts", {
    product_cart: [{ product_id: PRODUCT_IDS[options.plan], quantity: 1 }],
    customer: { email: options.email },
    metadata: { user_id: options.userId },
    billing_currency: "USD",
    minimal_address: true,
    feature_flags: {
      allow_currency_selection: false,
      allow_phone_number_collection: false,
      allow_discount_code: false,
    },
    return_url: options.returnUrl,
    cancel_url: options.cancelUrl,
  });
  if (!session.checkout_url) throw new DodoError("POST /checkouts: no checkout_url");
  return session.checkout_url;
}

/**
 * Moves a running subscription to another plan, less the unused time already paid for.
 * The plan changes only once the learner has paid on Dodo's page. Needs "Collect Plan Change
 * Payments by Payment Link" turned on in Dodo's settings. Null if there was nothing to pay.
 */
export async function changePlan(options: {
  subscriptionId: string;
  plan: PaidPlanId;
  returnUrl: string;
}) {
  const change = await request<{ payment_link?: string | null } | null>(
    "POST",
    `/subscriptions/${encodeURIComponent(options.subscriptionId)}/change-plan`,
    {
      product_id: PRODUCT_IDS[options.plan],
      quantity: 1,
      proration_billing_mode: "prorated_immediately",
      effective_at: "immediately",
      on_payment_failure: "prevent_change",
      collect_via_payment_link: true,
      // The learner may have left an earlier upgrade page without paying.
      cancel_older_payment_link: true,
      return_url: options.returnUrl,
    },
  );
  return change?.payment_link ?? null;
}

/** Stops renewal at the end of the month paid for, or turns it back on. */
export function setRenewal(subscriptionId: string, renews: boolean) {
  return request("PATCH", `/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    cancel_at_next_billing_date: !renews,
  });
}

/** Ends a subscription at once. */
export function endSubscription(subscriptionId: string) {
  return request("PATCH", `/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    status: "cancelled",
  });
}

/** Checks a webhook's signature (Standard Webhooks) against its exact body. */
export function isGenuineWebhook(headers: Headers, body: string) {
  const secret = process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!secret || !id || !timestamp || !signatures) return false;
  // Written so that a timestamp that is not a number is refused.
  if (!(Math.abs(Date.now() / 1000 - Number(timestamp)) <= MAX_WEBHOOK_AGE_S)) return false;

  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  if (key.length === 0) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return signatures.split(" ").some((entry) => {
    const [version, signature = ""] = entry.split(",");
    const given = Buffer.from(signature, "base64");
    return version === "v1" && given.length === expected.length && timingSafeEqual(given, expected);
  });
}
