import { isGenuineWebhook } from "@/lib/dodo";
import { recordPayment, syncSubscription } from "@/lib/payments";

/**
 * Dodo tells us here about payments, renewals and cancellations. Each call must carry a
 * valid signature, and only names what changed: the details are read from Dodo's API.
 */
export async function POST(request: Request) {
  const text = await request.text();
  if (!isGenuineWebhook(request.headers, text)) return new Response(null, { status: 401 });

  let event: { type?: unknown; data?: { subscription_id?: unknown; payment_id?: unknown } };
  try {
    event = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const type = String(event?.type);
  const { subscription_id: subscriptionId, payment_id: paymentId } = event?.data ?? {};

  try {
    if (type.startsWith("subscription.") && typeof subscriptionId === "string") {
      await syncSubscription(subscriptionId);
    } else if (type === "payment.succeeded" && typeof paymentId === "string") {
      await recordPayment(paymentId);
    }
  } catch (error) {
    console.error("Webhook failed:", error instanceof Error ? error.message : error);
    // Dodo tries again later.
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 200 });
}
