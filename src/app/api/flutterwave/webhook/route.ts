import { FlutterwaveError, isGenuineWebhook } from "@/lib/flutterwave";
import { confirmTransaction } from "@/lib/payments";
import { findUserByCustomer, setAutoRenew } from "@/lib/subscriptions";

/**
 * Flutterwave tells us here about payments, including monthly renewals, and cancelled
 * subscriptions. Each call must carry our secret hash, and each payment is checked again
 * with Flutterwave's API, so a forged or repeated call changes nothing.
 */
export async function POST(request: Request) {
  if (!isGenuineWebhook(request.headers.get("verif-hash"))) {
    return new Response(null, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    event?: string;
    "event.type"?: string;
    data?: { id?: unknown; status?: unknown; customer?: { id?: unknown } };
  } | null;
  const event = body?.event ?? body?.["event.type"] ?? "";
  const id = Number(body?.data?.id);

  try {
    if (event === "charge.completed" && Number.isSafeInteger(id) && id > 0) {
      await confirmTransaction(id);
    } else if (event === "subscription.cancelled") {
      // Cancelled at Flutterwave, for example after failed renewals.
      const customerId = Number(body?.data?.customer?.id);
      const userId = Number.isSafeInteger(customerId) ? await findUserByCustomer(customerId) : null;
      if (userId) await setAutoRenew(userId, false);
    }
  } catch (error) {
    console.error(
      "Webhook failed:",
      error instanceof FlutterwaveError || error instanceof Error ? error.message : error,
    );
    // Flutterwave tries again later.
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 200 });
}
